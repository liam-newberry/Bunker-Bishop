// A game as PGN with its review written in: marks, scores and better moves. No DOM.
import { makePgn, parseComment, makeComment, parsePgn } from 'chessops/pgn'
import { toPgn } from '../pgn/pgn'
import type { GameRecord, MoveClass, ReviewedMove } from '../types'
import { MATE } from './engine'
import { lineSan } from './explain'

/** The numbers PGN uses for !!, !, ?!, ? and ??. Other grades have no mark there. */
const MARKS: Partial<Record<MoveClass, number>> = { brilliant: 3, great: 1, inaccuracy: 6, mistake: 2, miss: 2, blunder: 4 }

export function annotatedPgn(game: GameRecord, reviewed: ReviewedMove[]): string {
  const [pgn] = parsePgn(toPgn(game), () => new Map())
  let i = 0
  for (const node of pgn.moves.mainline()) {
    const [move, review] = [game.moves[i], reviewed[i++]]
    if (!review) break
    const { cls, cpWhite, bestUci, opening } = review
    if (MARKS[cls]) node.nags = [MARKS[cls]]
    const words: string[] = []
    if (opening) words.push(`${opening}.`)
    if (['inaccuracy', 'mistake', 'miss', 'blunder'].includes(cls)) {
      const best = bestUci !== move.uci && lineSan(move.fenBefore, [bestUci])[0]
      words.push(`${cls[0].toUpperCase()}${cls.slice(1)}.${best ? ` ${best} was best.` : ''}`)
    }
    const old = parseComment(node.comments?.[0] ?? '') // the clock and the time taken
    node.comments = [
      makeComment({
        ...old,
        text: words.join(' '),
        // A forced mate is left out: the review doesn't keep how many moves it takes.
        ...(Math.abs(cpWhite) < MATE && { evaluation: { pawns: cpWhite / 100 } }),
      }).trim(),
    ].filter(Boolean)
  }
  return makePgn(pgn)
}
