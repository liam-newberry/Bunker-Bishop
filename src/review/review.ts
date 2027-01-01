import type { GameRecord, Review } from '../types'
import { analyse } from './analyse'
import { createAhead } from './ahead'
import { createGate } from './gate'
import { createStockfish, type Engine, type Evaluation } from './engine'
import { DEPTHS } from './store'

/** Each takes about 400 MB while a review runs, so no more than two, or three for the deepest one when you are waiting for it. */
const engineCount = (depth: number, quiet: boolean) =>
  Math.min(depth >= DEPTHS.Deepest && !quiet ? 3 : 2, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)))

/** How much further the second look goes. */
const FURTHER = 4

/** Held while the bot thinks. Work nobody is waiting for starts no search then. */
export const botThinks = createGate()
/** Looks at your game while you play it. The review of that game uses what it found. */
export const ahead = createAhead(() => createStockfish(), botThinks)
/** Follows this game after a move, for a review this deep. */
export const lookAhead = (game: GameRecord, depth: number) => ahead.follow(game, depth, depth + FURTHER)

/** An engine that starts with its first question, as a review of a game just played may have none. */
function lazy() {
  let engine: Engine | undefined
  let closed = false
  let stop = () => {}
  const stopped = new Promise<void>((resolve) => (stop = resolve))
  return {
    stopped, // so that nobody goes on waiting to ask it something
    async evaluate(fen: string, depth: number): Promise<Evaluation> {
      if (closed) throw new Error('review cancelled')
      return (engine ??= createStockfish()).evaluate(fen, depth)
    },
    close() {
      closed = true
      stop()
      engine?.close()
    },
  }
}

/** Reviews take turns, or their engines would add up. One you are waiting for goes before the quiet ones. */
let turn: Promise<void> = Promise.resolve()
let urgent = 0 // how many of those are waiting
let standAside: (() => void) | undefined // stops the quiet one on the go; it starts again later

/** `depth` is how far to look at each move. A `quiet` review runs behind whatever you are doing. */
export function createReview(depth = () => DEPTHS.Normal, quiet = false) {
  let engines: ReturnType<typeof lazy>[] = []
  let asked = 0
  const cancel = () => {
    asked++
    for (const engine of engines) engine.close()
    engines = []
  }
  const review: Review = async (game, onProgress) => {
    cancel()
    const mine = asked
    const found = ahead.found(game)
    const quick = depth() // the setting may change on the way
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
      let current: typeof engines = []
      try {
        if (mine !== asked) throw new Error('The review was stopped')
        if (aside) continue
        current = engines = Array.from({ length: engineCount(quick, quiet) }, lazy)
        if (quiet) standAside = () => {
          aside = true
          for (const engine of current) engine.close()
        }
        const share = current.map((engine) => ({
          async evaluate(fen: string, deeper?: number) {
            const far = deeper ? Math.max(deeper, quick + FURTHER) : quick
            const known = found(fen, far)
            if (known) return known
            if (quiet) await Promise.race([botThinks.open(), engine.stopped])
            return engine.evaluate(fen, far)
          },
        }))
        return await ahead.aside(() => analyse(game, share, onProgress))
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
