import type { Review } from '../types'
import { analyse } from './analyse'
import { createStockfish, type Engine } from './engine'

export function createReview() {
  let engine: Engine | undefined
  const cancel = () => {
    engine?.close()
    engine = undefined
  }
  const review: Review = async (game, onProgress) => {
    cancel()
    const current = (engine = createStockfish())
    try {
      return await analyse(game, current, onProgress)
    } finally {
      current.close()
    }
  }
  return { review, cancel }
}
