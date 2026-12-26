// The accuracy of a whole game, or a part of one. No DOM, no engine.
import type { ReviewedMove } from '../types'

/**
 * From the plain average of the moves, which flatters everyone, to the number Chess.com would show.
 * Fitted on 287 sides of Chess.com games that carry its own accuracy (December 2026). On 307 others half
 * came within 4 points of it; the plain average was 18 out.
 */
export const overall = (average: number) => Math.max(0, 100 - 2.993 * (100 - average) ** 0.8823)

export const gameAccuracy = (moves: ReviewedMove[]) => overall(moves.reduce((sum, m) => sum + m.accuracy, 0) / moves.length)
