// What a line of an opening is made of, and what to drill next. No DOM.
import { castlingSide, Chess } from 'chessops/chess'
import { makeFen } from 'chessops/fen'
import { makeSanAndPlay, parseSan } from 'chessops/san'
import type { NormalMove } from 'chessops/types'
import { kingCastlesTo, makeSquare, makeUci } from 'chessops/util'
import { book, key } from '../game/opening'
import { record, type Progress } from '../practice/puzzles'
import { OPENINGS, type Opening, type Variation } from './openings'

export interface Move { uci: string; san: string; fenBefore: string; why?: string }
export interface Line { opening: Opening; name: string; about: string; alt?: string; moves: Move[] }

/** Plays a move on `pos`. */
function step(pos: Chess, move: NormalMove): Move {
  const fenBefore = makeFen(pos.toSetup())
  // chessops writes castling as king-takes-rook; the board expects e1g1.
  const side = castlingSide(pos, move)
  const uci = side ? makeSquare(move.from) + makeSquare(kingCastlesTo(pos.turn, side)) : makeUci(move)
  return { uci, san: makeSanAndPlay(pos, move), fenBefore }
}

/** Throws if a move is illegal, so a slip in the list can't go unnoticed. */
export function readMoves(text: string): Move[] {
  const pos = Chess.default()
  const moves: Move[] = []
  for (const [part, why] of text.matchAll(/\{([^}]*)\}|\S+/g)) {
    if (why !== undefined) {
      moves[moves.length - 1].why = why
      continue
    }
    const move = parseSan(pos, part) as NormalMove | undefined
    if (!move) throw new Error(`${part} is not a legal move in: ${text}`)
    moves.push(step(pos, move))
  }
  return moves
}

/** All lines of an opening. A move explained in one is explained in every other. */
export function readLines(opening: Opening): Line[] {
  const lines = opening.lines.map(({ line, ...rest }: Variation) => ({ ...rest, opening, moves: readMoves(line) }))
  const id = (m: Move) => `${key(m.fenBefore)} ${m.san}`
  const reasons = new Map(lines.flatMap((l) => l.moves.filter((m) => m.why).map((m) => [id(m), m.why])))
  for (const move of lines.flatMap((l) => l.moves)) move.why = reasons.get(id(move))
  return lines
}

/** Every named variation of an opening, each by its shortest way there, in order of name. */
export function named(opening: Opening): { name: string; moves: Move[] }[] {
  const found = new Map<string, Move[]>()
  const seen = new Set<string>()
  let edge = opening.roots.map((root) => {
    const pos = Chess.default()
    return { pos, moves: root.split(' ').map((san) => step(pos, parseSan(pos, san) as NormalMove)) }
  })
  while (edge.length) {
    const next: typeof edge = []
    for (const { pos, moves } of edge) {
      const at = key(makeFen(pos.toSetup()))
      if (seen.has(at)) continue
      seen.add(at)
      const name = book[at]
      if (name && !found.has(name) && opening.named.some((start) => name.startsWith(start))) found.set(name, moves)
      for (const [from, dests] of pos.allDests())
        for (const to of dests) {
          const after = pos.clone()
          const move = step(after, { from, to })
          if (key(makeFen(after.toSetup())) in book) next.push({ pos: after, moves: [...moves, move] })
        }
    }
    edge = next
  }
  return [...found].map(([name, moves]) => ({ name, moves })).sort((a, b) => a.name.localeCompare(b.name))
}

/** The moves of a line that are yours to find. */
export const yours = (line: Line) => line.moves.filter((m) => m.fenBefore.split(' ')[1] === line.opening.side[0])

/** A position whichever order the moves came in. */
export const spot = (line: Line, move: Move) => `${line.opening.id}${line.alt ? `/${line.alt}` : ''} ${key(move.fenBefore)}`

export const LINES = OPENINGS.flatMap(readLines)

export type State = 'new' | 'due' | 'learned' | 'resting'
/** New until every move has been played from memory; learned once each was right on two different days. */
export function state(line: Line, progress: Progress, day: number): State {
  const known = yours(line).map((m) => progress[spot(line, m)])
  if (known.some((k) => !k)) return 'new'
  if (known.some((k) => k.due <= day)) return 'due'
  return known.every((k) => k.level >= 2) ? 'learned' : 'resting'
}

/** The line to do next: what is due, then what is new, then any but the last one. */
export function choose(lines: Line[], progress: Progress, day: number, last?: Line, random = Math.random): Line {
  for (const wanted of ['due', 'new']) {
    const found = lines.find((l) => state(l, progress, day) === wanted)
    if (found) return found
  }
  const others = lines.length > 1 ? lines.filter((l) => l !== last) : lines
  return others[Math.floor(random() * others.length)]
}

/** A right answer counts once a day, since lines share their first moves. A miss always counts. */
export function answered(progress: Progress, id: string, right: boolean, day: number): Progress {
  return right && progress[id]?.due > day ? progress : record(progress, id, right, day)
}
