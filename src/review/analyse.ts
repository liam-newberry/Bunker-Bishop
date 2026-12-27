import { Chess } from 'chessops/chess'
import { makeFen, parseFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
import type { NormalMove } from 'chessops/types'
import type { GameRecord, ReviewedMove } from '../types'
import { MATE, type Engine, type Evaluation } from './engine'
import { classify, deliversMate, newlyOffered, offered, sacrificed } from './classify'
import data from './book.json'

/** How deep the second look goes, for moves in doubt and moves that might be brilliant. */
const DEEP = 16
/**
 * A move that may lose this much gets a second look before it gets its label: a quick search is a few
 * points out, and now and then far out. Past the upper end there is no doubt.
 */
const DOUBT = [3, 30]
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

type Searcher = Pick<Engine, 'evaluate'>

export async function analyse(
  game: GameRecord,
  engine: Searcher | Searcher[], // several share the work
  onProgress: (done: number, total: number) => void,
): Promise<Evidenced[]> {
  if (!game.moves.length) return []
  const fens = game.moves.map((m) => m.fenBefore)
  const last = position(fens[fens.length - 1])
  last.play(parseUci(game.moves[game.moves.length - 1].uci)!)
  fens.push(makeFen(last.toSetup()))

  // A FEN has no history, so spot a threefold or fifty-move draw at the end here. Elsewhere a player
  // has to claim one, so it counts only if the game was drawn.
  const final = fens[fens.length - 1]
  const drawn = game.result === '1/2-1/2' && (fens.filter((f) => key(f) === key(final)).length >= 3 || last.halfmoves >= 100)

  const engines = [engine].flat()
  /**
   * Searches these positions, each engine taking one unbroken stretch: an engine remembers what it
   * saw in the positions before, which makes the next one quicker and the scores steadier.
   * One that is done takes over the later half of the longest stretch left.
   */
  const searchAll = async (wanted: number[], depth?: number, onEach = () => {}) => {
    const found = new Map<number, Evaluation>()
    const size = Math.ceil(wanted.length / engines.length)
    const stretches = engines.map((_, n) => wanted.slice(n * size, (n + 1) * size))
    await Promise.all(engines.map(async (e, n) => {
      for (;;) {
        if (!stretches[n].length) {
          const longest = stretches.reduce((a, b) => (b.length > a.length ? b : a))
          stretches[n] = longest.splice(Math.floor(longest.length / 2))
        }
        const i = stretches[n].shift()
        if (i === undefined) return
        found.set(i, await search(e, i, depth))
        onEach()
      }
    }))
    return found
  }
  const search = async (engine: Searcher, i: number, depth?: number): Promise<Evaluation> => {
    const pos = position(fens[i])
    // A finished position needs no search: mated, or drawn.
    if (pos.isEnd()) return { cp: pos.isCheckmate() ? -MATE : 0, best: '' }
    if (drawn && i === fens.length - 1) return { cp: 0, best: '' }
    return engine.evaluate(fens[i], depth)
  }
  let done = 0
  const quick = await searchAll([...fens.keys()], undefined, () => onProgress(++done, fens.length))
  const evaluations = fens.map((_, i) => quick.get(i)!)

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
  const doubtful = (i: number) => {
    const [before, after] = [evaluations[i], evaluations[i + 1]]
    const settled = game.moves[i].uci === before.best || winPercent(-after.cp) >= 87 || winPercent(before.cp) <= 8
    return !settled && loss(i) >= DOUBT[0] && loss(i) < DOUBT[1]
  }
  const first = candidates.slice(0, MAX_DEEP)
  const again = [...game.moves.keys()].filter((i) => first.includes(i) || doubtful(i))
  // A position between two of the moves is searched once.
  const found = await searchAll([...new Set(again.flatMap((i) => [i, i + 1]))], DEEP)
  for (const i of again) deep.set(i, [found.get(i)!, found.get(i + 1)!])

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
    return { ...graded.reviewed, before: brief(graded.before), after: brief(after) }
  })
}

/** A graded move with the two looks it was graded on, so nothing explains it from other ones. */
export interface Evidenced extends ReviewedMove {
  before?: Evaluation // for the mover
  after?: Evaluation // for the opponent
  choices?: number // legal moves there were
}
/** Enough of the line for every explanation, without filling the disk. */
const brief = (e: Evaluation): Evaluation => ({ ...e, ...(e.pv && { pv: e.pv.slice(0, 10) }) })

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
export function grade(asked: Graded) {
  const pos = position(asked.fen)
  const played = parseUci(asked.uci) as NormalMove
  // Checkmate can't be improved on, so when there are several the one played is the best.
  const mates = deliversMate(pos, played)
  const g = mates ? { ...asked, before: { ...asked.before, best: asked.uci, pv: [asked.uci] } } : asked
  const after = -g.after.cp // from the mover's side
  const isBest = g.uci === g.before.best
  // The engine's own choice loses nothing by definition; a gap here is search noise.
  const winDrop = isBest ? 0 : Math.max(0, winPercent(g.before.cp) - winPercent(after))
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
    letsMate: (g.after.mate ?? 0) > 0 && !((g.before.mate ?? 0) < 0),
    unverified: g.unverified,
  })
  // Counting pieces also catches en passant, where the landing square was empty.
  const captured = position(g.next).board.occupied.size() < pos.board.occupied.size()
  const reviewed: Evidenced = {
    cpWhite: pos.turn === 'white' ? after : -after,
    bestUci: g.before.best,
    winDrop,
    accuracy: accuracy(winDrop),
    cls,
    choices: [...pos.allDests().values()].reduce((sum, to) => sum + to.size(), 0),
    ...(inBook && book[reached] && { opening: book[reached] }),
  }
  return { reviewed, inBook, before: g.before, capturedOn: captured ? played.to : undefined }
}
