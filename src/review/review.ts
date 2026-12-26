import type { Review } from '../types'
import { analyse } from './analyse'
import { createStockfish, type Engine } from './engine'
import { DEPTHS } from './store'

/** Each takes about 400 MB while a review runs, so no more than two. */
const engineCount = () => Math.min(2, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)))

/** How much further the second look goes. */
const FURTHER = 4

/** Reviews take turns, or their engines would add up. One you are waiting for goes before the quiet ones. */
let turn: Promise<void> = Promise.resolve()
let urgent = 0 // how many of those are waiting
let standAside: (() => void) | undefined // stops the quiet one on the go; it starts again later

/** `depth` is how far to look at each move. A `quiet` review runs behind whatever you are doing. */
export function createReview(depth = () => DEPTHS.Normal, quiet = false) {
  let engines: Engine[] = []
  let asked = 0
  const cancel = () => {
    asked++
    for (const engine of engines) engine.close()
    engines = []
  }
  const review: Review = async (game, onProgress) => {
    cancel()
    const mine = asked
    if (!quiet) {
      urgent++
      standAside?.()
    }
    for (;;) {
      const before = turn
      let done!: () => void
      turn = new Promise((resolve) => (done = resolve))
      await before
      if (!quiet) urgent--
      let aside = !!urgent && quiet
      let current: Engine[] = []
      try {
        if (mine !== asked) throw new Error('The review was stopped')
        if (aside) continue
        current = engines = Array.from({ length: engineCount() }, () => createStockfish())
        if (quiet) standAside = () => {
          aside = true
          for (const engine of current) engine.close()
        }
        const share = current.map((engine) => ({
          evaluate: (fen: string, deeper?: number) => engine.evaluate(fen, deeper ? Math.max(deeper, depth() + FURTHER) : depth()),
        }))
        return await analyse(game, share, onProgress)
      } catch (error) {
        if (!aside || mine !== asked) throw error
      } finally {
        standAside = undefined
        for (const engine of current) engine.close()
        done()
      }
    }
  }
  return { review, cancel }
}
