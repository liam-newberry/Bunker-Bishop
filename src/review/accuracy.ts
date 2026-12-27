// The accuracy of a whole game, or a part of one. No DOM, no engine.
import type { MoveClass, ReviewedMove } from '../types'
import { winPercent, type Evidenced } from './analyse'
import weights from './accuracy.json'

/** From a plain average of the moves to the number Chess.com would show. Only for averages saved before that number was used. */
export const overall = (average: number) => Math.max(0, 100 - 2.993 * (100 - average) ** 0.8823)

const { hidden, out, curve } = weights
const cap = (cp: number) => Math.max(-3000, Math.min(3000, cp))
/** Where each step of a move's cost begins, in points of winning chance given away, and how soft it is. */
const STEPS = [[-6, 2], [-2, 1], [0, 0.6], [2, 0.7], [5, 1.5], [12, 3], [25, 6]]
const NOT_BEST: MoveClass[] = ['excellent', 'good']
const layer = (rows: number[][], x: number[]) => rows.map((row) => x.reduce((sum, v, i) => sum + v * row[i], row[x.length]))

/** How much a move counts, and what it costs. The best move costs nothing. */
function judge(m: Evidenced): [weight: number, cost: number] {
  // Without the two looks: the same drop, from a level position.
  const cp = m.before?.cp ?? 0
  const win = winPercent(cp)
  const after = m.before && m.after ? -m.after.cp : undefined
  const lost = after === undefined ? m.winDrop : win - winPercent(after)
  const side = win / 50 - 1
  const choices = m.choices ?? 30
  const position = [side, Math.tanh(cp / 600), Math.abs(side), Math.log(choices) / 2 - 1.5, choices <= 1 ? 1 : 0]
  // Each is above 0 and depends on the position alone, and every step grows with the loss: a worse move can only cost more.
  const [weight, ...costs] = layer(out, layer(hidden, position).map(Math.tanh)).map((v) => Math.log1p(Math.exp(v)))
  if (!m.winDrop && !NOT_BEST.includes(m.cls)) return [weight + 0.02, 0]
  const pawns = after === undefined ? 0 : Math.max(0, cap(cp) - cap(after))
  const steps = [1, 1 - Math.exp(-pawns / 60), 1 - Math.exp(-pawns / 300), ...STEPS.map(([at, soft]) => 1 / (1 + Math.exp((at - lost) / soft)))]
  return [weight + 0.02, steps.reduce((sum, step, i) => sum + step * costs[i], 0)]
}

/**
 * The number Chess.com would show for these moves. Learned from 3,948 of its games that carry its own accuracy
 * (December 2026). On 1,214 games kept out it came within 3.1 points of it for half the players, and within 10 for
 * 93 in 100.
 */
export function gameAccuracy(moves: ReviewedMove[]) {
  let [sum, total] = [0, 0]
  for (const [weight, cost] of moves.map(judge)) {
    sum += weight * cost
    total += weight
  }
  return Math.max(0, 100 - curve[0] * (sum / total) ** curve[1])
}
