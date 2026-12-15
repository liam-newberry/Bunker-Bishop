import { Chess } from 'chessops/chess'
import { makeFen, parseFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
import type { NormalMove } from 'chessops/types'
import type { GameRecord, ReviewedMove } from '../types'
import { MATE, type Engine, type Evaluation } from './engine'
import { classify } from './classify'
import data from './book.json'

/** Known opening positions (see scripts/build-book.mjs). */
const book = data as Record<string, string>

// Formulas from Lichess.
export const winPercent = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)

export const accuracy = (winDrop: number) =>
  Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * winDrop) - 3.1669))

/** A position without its move counters, as the book knows it. */
const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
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

  let inBook = true
  let previousDrop = 0
  let capturedOn: number | undefined // square of the previous move, if it captured
  return game.moves.map((move, i) => {
    const graded = grade({
      fen: fens[i], uci: move.uci, next: fens[i + 1], before: evaluations[i], after: evaluations[i + 1],
      inBook, previousDrop, capturedOn,
    })
    ;({ inBook, capturedOn } = graded)
    previousDrop = graded.reviewed.winDrop
    return graded.reviewed
  })
}

export interface Graded {
  fen: string // before the move
  uci: string
  next: string // after it
  before: Evaluation
  after: Evaluation // scored for the opponent
  inBook: boolean // every earlier move was book
  previousDrop: number
  capturedOn?: number
}

/** One move's label, shared by the review and the coach so they agree. */
export function grade(g: Graded) {
  const after = -g.after.cp // from the mover's side
  const winDrop = Math.max(0, winPercent(g.before.cp) - winPercent(after))
  const pos = position(g.fen)
  const played = parseUci(g.uci) as NormalMove
  const reached = key(g.next)
  const inBook = g.inBook && reached in book && winDrop < 10
  const cls = classify({
    pos,
    move: played,
    inBook,
    isBest: g.uci === g.before.best,
    winBefore: winPercent(g.before.cp),
    winAfter: winPercent(after),
    winSecond: g.before.second === undefined ? undefined : winPercent(g.before.second),
    previousDrop: g.previousDrop,
    recapture: played.to === g.capturedOn,
  })
  // Counting pieces also catches en passant, where the landing square was empty.
  const captured = position(g.next).board.occupied.size() < pos.board.occupied.size()
  const reviewed: ReviewedMove = {
    cpWhite: pos.turn === 'white' ? after : -after,
    bestUci: g.before.best,
    winDrop,
    accuracy: accuracy(winDrop),
    cls,
    ...(inBook && book[reached] && { opening: book[reached] }),
  }
  return { reviewed, inBook, capturedOn: captured ? played.to : undefined }
}
