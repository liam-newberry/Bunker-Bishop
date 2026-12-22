import { Chess } from 'chessops/chess'
import { makeFen, parseFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
import type { NormalMove } from 'chessops/types'
import type { GameRecord, ReviewedMove } from '../types'
import { MATE, type Engine, type Evaluation } from './engine'
import { classify, newlyOffered, offered, sacrificed } from './classify'
import data from './book.json'

/** How deep the search goes for moves that might be brilliant. */
const DEEP = 18
/**
 * Before a move is called a mistake or a blunder it gets a second look, this deep: a quick search is a
 * point or two out, and now and then far out. Past the upper end there is no doubt.
 */
const DOUBT = [8.5, 30]
const SECOND = 16
/** At most this many moves per game, to keep the review quick. */
const MAX_DEEP = 12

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

  const search = async (i: number, depth?: number): Promise<Evaluation> => {
    const pos = position(fens[i])
    // A finished position needs no search: mated, or drawn.
    if (pos.isEnd()) return { cp: pos.isCheckmate() ? -MATE : 0, best: '' }
    if (drawn && i === fens.length - 1) return { cp: 0, best: '' }
    return engine.evaluate(fens[i], depth)
  }
  const evaluations: Evaluation[] = []
  for (const i of fens.keys()) {
    evaluations.push(await search(i))
    onProgress(evaluations.length, fens.length)
  }

  // Brilliant moves are rare and easy to get wrong, so moves that might be one get a deeper look.
  // The deeper answers are used for that move alone: mixing depths between neighbours would
  // invent drops that are not there.
  const deep = new Map<number, [Evaluation, Evaluation]>()
  const candidates: number[] = []
  for (const [i, move] of game.moves.entries()) {
    const [before, after] = [evaluations[i], evaluations[i + 1]]
    // Shallow searches are noisy, so be generous about who gets the deeper look.
    const near = winPercent(before.cp) - winPercent(-after.cp) <= 15
    const pos = position(fens[i])
    const played = parseUci(move.uci) as NormalMove
    if (near && (sacrificed(pos, played, after.pv) >= 2 || offered(pos, played, after.pv) >= 3)) candidates.push(i)
  }
  // The biggest sacrifices first, then those that give least away.
  const loss = (i: number) => winPercent(evaluations[i].cp) - winPercent(-evaluations[i + 1].cp)
  const size = (i: number) => {
    const pos = position(fens[i])
    const played = parseUci(game.moves[i].uci) as NormalMove
    return Math.max(sacrificed(pos, played, evaluations[i + 1].pv), offered(pos, played, evaluations[i + 1].pv))
  }
  candidates.sort((a, b) => size(b) - size(a) || loss(a) - loss(b))
  // A position between two candidate moves is searched once.
  const looker = (depth: number) => {
    const looked = new Map<number, Evaluation>()
    return async (i: number) => looked.get(i) ?? (looked.set(i, await search(i, depth)), looked.get(i)!)
  }
  const look = looker(DEEP)
  for (const i of candidates.slice(0, MAX_DEEP)) deep.set(i, [await look(i), await look(i + 1)])

  const again = looker(SECOND)
  for (const [i, move] of game.moves.entries()) {
    const [before, after] = [evaluations[i], evaluations[i + 1]]
    const settled = move.uci === before.best || winPercent(-after.cp) >= 87 || winPercent(before.cp) <= 8
    if (!deep.has(i) && !settled && loss(i) >= DOUBT[0] && loss(i) < DOUBT[1]) deep.set(i, [await again(i), await again(i + 1)])
  }

  let inBook = true
  let previousDrop = 0
  let capturedOn: number | undefined // square of the previous move, if it captured
  return game.moves.map((move, i) => {
    const [before, after] = deep.get(i) ?? [evaluations[i], evaluations[i + 1]]
    const graded = grade({
      fen: fens[i], uci: move.uci, next: fens[i + 1], before, after,
      inBook, previousDrop, capturedOn,
      unverified: candidates.includes(i) && !deep.has(i),
    })
    ;({ inBook, capturedOn } = graded)
    // Always from the quick search, so the next move is judged against like with like.
    previousDrop = move.uci === evaluations[i].best ? 0 : Math.max(0, winPercent(evaluations[i].cp) - winPercent(-evaluations[i + 1].cp))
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
  unverified?: boolean // a brilliant move would need the deeper look it did not get
}

/** One move's label, shared by the review and the coach so they agree. */
export function grade(g: Graded) {
  const after = -g.after.cp // from the mover's side
  const isBest = g.uci === g.before.best
  // The engine's own choice loses nothing by definition; a gap here is search noise.
  const winDrop = isBest ? 0 : Math.max(0, winPercent(g.before.cp) - winPercent(after))
  const pos = position(g.fen)
  const played = parseUci(g.uci) as NormalMove
  const reached = key(g.next)
  const inBook = g.inBook && reached in book && winDrop < 5
  const cls = classify({
    pos,
    move: played,
    inBook,
    isBest,
    winBefore: winPercent(g.before.cp),
    winAfter: winPercent(after),
    winSecond: g.before.second === undefined ? undefined : winPercent(g.before.second),
    previousDrop: g.previousDrop,
    recapture: played.to === g.capturedOn,
    sacrificed: sacrificed(pos, played, g.after.pv),
    offered: offered(pos, played, g.after.pv),
    fresh: newlyOffered(pos, played),
    mateBefore: g.before.mate !== undefined && g.before.mate > 0 ? g.before.mate : undefined,
    mateAfter: g.after.mate !== undefined ? -g.after.mate : undefined,
    unverified: g.unverified,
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
