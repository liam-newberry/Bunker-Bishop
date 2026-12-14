import { Chess } from 'chessops/chess'
import { makeFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
import type { GameRecord } from '../types'

/** A game record from a list of moves, for tests. */
export function fromUci(ucis: string[]): GameRecord {
  const pos = Chess.default()
  const moves = ucis.map((uci) => {
    const fenBefore = makeFen(pos.toSetup())
    pos.play(parseUci(uci)!)
    return { uci, san: uci, fenBefore, clockMs: 0, elapsedMs: 0 }
  })
  return { moves, timeControl: { baseMs: 0, incrementMs: 0 }, white: 'w', black: 'b', result: '*', date: '2026.01.01' }
}
