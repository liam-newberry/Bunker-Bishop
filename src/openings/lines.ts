// What a line of an opening is made of, and what to drill next. No DOM.
import { castlingSide, Chess } from 'chessops/chess'
import { makeFen } from 'chessops/fen'
import { makeSanAndPlay, parseSan } from 'chessops/san'
import type { NormalMove } from 'chessops/types'
import { kingCastlesTo, makeSquare, makeUci } from 'chessops/util'
import { openingName } from '../game/opening'
import { record, type Progress } from '../practice/puzzles'
import { OPENINGS, type Opening } from './openings'

export interface Move { uci: string; san: string; fenBefore: string }
export interface Line { opening: Opening; name: string; moves: Move[] }

/** Throws if a move is illegal, so a slip in the list can't go unnoticed. */
export function readLine(opening: Opening, text: string): Line {
  const pos = Chess.default()
  const moves = text.split(' ').map((written) => {
    const fenBefore = makeFen(pos.toSetup())
    const move = parseSan(pos, written) as NormalMove | undefined
    if (!move) throw new Error(`${written} is not a legal move in: ${text}`)
    // chessops writes castling as king-takes-rook; the board expects e1g1.
    const side = castlingSide(pos, move)
    const uci = side ? makeSquare(move.from) + makeSquare(kingCastlesTo(pos.turn, side)) : makeUci(move)
    return { uci, san: makeSanAndPlay(pos, move), fenBefore }
  })
  return { opening, name: openingName(moves as never, moves.length, makeFen(pos.toSetup())), moves }
}

/** The moves of a line that are yours to find. */
export const yours = (line: Line) => line.moves.filter((m) => m.fenBefore.split(' ')[1] === line.opening.side[0])

/** A position whichever order the moves came in. */
export const spot = (line: Line, move: Move) => `${line.opening.id} ${move.fenBefore.split(' ').slice(0, 4).join(' ')}`

export const LINES = OPENINGS.flatMap((o) => o.lines.map((text) => readLine(o, text)))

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
