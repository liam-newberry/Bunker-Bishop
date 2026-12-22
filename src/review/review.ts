import type { Review } from '../types'
import { analyse } from './analyse'
import { createStockfish, type Engine } from './engine'

/** More than three barely helps, and half the computer stays free for everything else. */
const engineCount = () => Math.min(3, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)))

/** `depth` is how far to look at each move. */
export function createReview(depth?: () => number) {
  let engines: Engine[] = []
  const cancel = () => {
    for (const engine of engines) engine.close()
    engines = []
  }
  const review: Review = async (game, onProgress) => {
    cancel()
    const current = (engines = Array.from({ length: engineCount() }, createStockfish))
    try {
      const share = current.map((engine) => ({
        evaluate: (fen: string, deeper?: number) => engine.evaluate(fen, deeper && Math.max(deeper, depth?.() ?? 0) || depth?.()),
      }))
      return await analyse(game, share, onProgress)
    } finally {
      for (const engine of current) engine.close()
    }
  }
  return { review, cancel }
}
