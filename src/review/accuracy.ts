// The accuracy of a whole game, or a part of one. No DOM, no engine.
import type { ReviewedMove } from '../types'
import type { Evidenced } from './analyse'

/** From a plain average of the moves to the number Chess.com would show. Only for averages saved before that number was used. */
export const overall = (average: number) => Math.max(0, 100 - 2.993 * (100 - average) ** 0.8823)

/** How much a move counts: 1 in a level position, less the more it was decided, when most moves do no harm. */
function weight(m: Evidenced) {
  const cp = Math.min(3000, Math.abs(m.before?.cp ?? m.cpWhite))
  return 1 / Math.cosh(0.000436 * cp) ** 2
}

/**
 * The number Chess.com would show for these moves. Fitted on 297 of its games that carry its own accuracy (December
 * 2026). On games kept out of the fitting half came within 3.7 points of it, and nine in ten within 10. What is left
 * is mostly shared by both players of a game and can't be seen in the moves.
 */
export function gameAccuracy(moves: ReviewedMove[]) {
  let [sum, total] = [0, 0]
  for (const m of moves) {
    sum += weight(m) * m.accuracy
    total += weight(m)
  }
  return Math.max(0, 100 - 2.115 * Math.max(0, 100 - sum / total) ** 0.974)
}
