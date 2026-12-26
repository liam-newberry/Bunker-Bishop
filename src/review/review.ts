import type { Review } from '../types'
import { analyse } from './analyse'
import { createStockfish, type Engine } from './engine'
import { DEPTHS } from './store'

/** Each takes about 400 MB while a review runs, so no more than two. */
const engineCount = () => Math.min(2, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)))

/** How much further the second look goes. */
const FURTHER = 4

/** `depth` is how far to look at each move. */
export function createReview(depth = () => DEPTHS.Normal) {
  let engines: Engine[] = []
  const cancel = () => {
    for (const engine of engines) engine.close()
    engines = []
  }
  const review: Review = async (game, onProgress) => {
    cancel()
    const current = (engines = Array.from({ length: engineCount() }, () => createStockfish()))
    try {
      const share = current.map((engine) => ({
        evaluate: (fen: string, deeper?: number) => engine.evaluate(fen, deeper ? Math.max(deeper, depth() + FURTHER) : depth()),
      }))
      return await analyse(game, share, onProgress)
    } finally {
      for (const engine of current) engine.close()
    }
  }
  return { review, cancel }
}
