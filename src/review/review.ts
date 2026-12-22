import type { Review } from '../types'
import { analyse } from './analyse'
import { createStockfish, type Engine } from './engine'

/** `depth` is how far to look at each move. */
export function createReview(depth?: () => number) {
  let engine: Engine | undefined
  const cancel = () => {
    engine?.close()
    engine = undefined
  }
  const review: Review = async (game, onProgress) => {
    cancel()
    const current = (engine = createStockfish())
    try {
      const evaluate: Engine['evaluate'] = (fen, deeper) => current.evaluate(fen, deeper && Math.max(deeper, depth?.() ?? 0) || depth?.())
      return await analyse(game, { evaluate }, onProgress)
    } finally {
      current.close()
    }
  }
  return { review, cancel }
}
