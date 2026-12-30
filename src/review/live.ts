// Looks at whatever position is on screen, one search at a time.
import { Chess } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { createStockfish, MATE, type Engine, type Evaluation } from './engine'

export function createLive() {
  let engine: Engine | undefined
  const known = new Map<string, Promise<Evaluation>>()
  let busy = 0
  return {
    evaluate(fen: string): Promise<Evaluation> {
      let result = known.get(fen)
      if (!result) {
        const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap()
        result = pos.isEnd()
          ? Promise.resolve({ cp: pos.isCheckmate() ? -MATE : 0, best: '' })
          : (engine ??= createStockfish()).evaluate(fen)
        known.set(fen, result)
        busy++
        result.finally(() => busy--).catch(() => {
          known.delete(fen)
          engine?.close() // a failed engine stays failed, so start a new one next time
          engine = undefined
        })
      }
      return result
    },
    /** Lets an idle engine go and keeps what it found. The next question starts another. */
    rest() {
      if (busy) return
      engine?.close()
      engine = undefined
    },
    close() {
      engine?.close()
      engine = undefined
      known.clear()
    },
  }
}
