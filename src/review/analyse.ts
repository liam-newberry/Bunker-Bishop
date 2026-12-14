import { Chess } from 'chessops/chess'
import { makeFen, parseFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
import type { GameRecord, MoveClass, ReviewedMove } from '../types'
import { MATE, type Engine, type Evaluation } from './engine'

// Formulas from Lichess.
export const winPercent = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)

export const accuracy = (winDrop: number) =>
  Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * winDrop) - 3.1669))

export function classify(winDrop: number, isBest: boolean): MoveClass {
  if (winDrop >= 15) return 'blunder'
  if (winDrop >= 10) return 'mistake'
  if (winDrop >= 5) return 'inaccuracy'
  return isBest ? 'best' : 'good'
}

const position = (fen: string) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap()

export async function analyse(
  game: GameRecord,
  engine: Pick<Engine, 'evaluate'>,
  onProgress: (done: number, total: number) => void,
): Promise<ReviewedMove[]> {
  if (!game.moves.length) return []
  const fens = game.moves.map((m) => m.fenBefore)
  const last = position(fens[fens.length - 1])
  last.play(parseUci(game.moves[game.moves.length - 1].uci)!)
  fens.push(makeFen(last.toSetup()))

  // A FEN has no history, so spot a threefold or fifty-move draw at the end here.
  const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
  const final = fens[fens.length - 1]
  const drawn = fens.filter((f) => key(f) === key(final)).length >= 3 || last.halfmoves >= 100

  const evaluations: Evaluation[] = []
  for (const [i, fen] of fens.entries()) {
    const pos = position(fen)
    // A finished position needs no search: mated, or drawn.
    if (pos.isEnd()) evaluations.push({ cp: pos.isCheckmate() ? -MATE : 0, best: '' })
    else if (drawn && i === fens.length - 1) evaluations.push({ cp: 0, best: '' })
    else evaluations.push(await engine.evaluate(fen))
    onProgress(evaluations.length, fens.length)
  }

  return game.moves.map((move, i) => {
    const before = evaluations[i]
    const after = -evaluations[i + 1].cp // from the mover's side
    const winDrop = Math.max(0, winPercent(before.cp) - winPercent(after))
    return {
      cpWhite: position(fens[i]).turn === 'white' ? after : -after,
      bestUci: before.best,
      winDrop,
      accuracy: accuracy(winDrop),
      cls: classify(winDrop, move.uci === before.best),
    }
  })
}
