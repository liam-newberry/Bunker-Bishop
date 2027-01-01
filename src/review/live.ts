// Looks at whatever position is on screen, one search at a time.
import { Chess } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { createStockfish, MATE, type Engine, type Evaluation } from './engine'

export function createLive() {
  let engine: Engine | undefined
  const known = new Map<string, Promise<Evaluation>>()
  let busy = 0
  let resting = false
  /** While resting, the engine goes as soon as it has nothing to do. */
  const letGo = () => {
    if (!resting || busy) return
    engine?.close()
    engine = undefined
  }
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
        result.finally(() => {
          busy--
          letGo()
        }).catch(() => {
          known.delete(fen)
          engine?.close() // a failed engine stays failed, so start a new one next time
          engine = undefined
        })
      }
      return result
    },
    /** On: lets the engine go whenever it is idle, and keeps what it found. Off: keeps it ready for the next question. */
    rest(on: boolean) {
      resting = on
      letGo()
    },
    close() {
      engine?.close()
      engine = undefined
      known.clear()
    },
  }
}
