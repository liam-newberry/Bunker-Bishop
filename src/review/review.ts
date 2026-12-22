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
    const current = (engine = createStockfish(depth?.()))
    try {
      return await analyse(game, current, onProgress)
    } finally {
      current.close()
    }
  }
  return { review, cancel }
}
