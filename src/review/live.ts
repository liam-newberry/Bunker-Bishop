// Looks at whatever position is on screen, one search at a time.
import { Chess } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { createStockfish, MATE, type Engine, type Evaluation } from './engine'

export function createLive() {
  let engine: Engine | undefined
  const known = new Map<string, Promise<Evaluation>>()
  return {
    evaluate(fen: string): Promise<Evaluation> {
      let result = known.get(fen)
      if (!result) {
        const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap()
        result = pos.isEnd()
          ? Promise.resolve({ cp: pos.isCheckmate() ? -MATE : 0, best: '' })
          : (engine ??= createStockfish()).evaluate(fen)
        known.set(fen, result)
        result.catch(() => {
          known.delete(fen)
          engine?.close() // a failed engine stays failed, so start a new one next time
          engine = undefined
        })
      }
      return result
    },
    close() {
      engine?.close()
      engine = undefined
      known.clear()
    },
  }
}
