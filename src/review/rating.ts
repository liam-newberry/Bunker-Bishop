import type { ReviewedMove } from '../types'

const MIN_MOVES = 5
const cap = (cp: number) => Math.max(-1000, Math.min(1000, cp))

/**
 * A rough rating for how one side played, from its average centipawn loss
 * (a common curve fit, not an official formula). Book moves don't count.
 */
export function gameRating(
  reviewed: ReviewedMove[],
  side: 'white' | 'black',
  blackStarts = false,
  customStart = false, // then the first move has no known score before it
) {
  const parity = (side === 'white') !== blackStarts ? 0 : 1
  const losses: number[] = []
  reviewed.forEach((move, i) => {
    if (i % 2 !== parity || move.cls === 'book' || (i === 0 && customStart)) return
    const before = cap(i ? reviewed[i - 1].cpWhite : 20) // the start is about +0.2
    const change = before - cap(move.cpWhite)
    losses.push(Math.max(0, side === 'white' ? change : -change))
  })
  if (losses.length < MIN_MOVES) return undefined
  const average = losses.reduce((a, b) => a + b, 0) / losses.length
  return Math.max(100, Math.round((3100 * Math.exp(-0.01 * average)) / 50) * 50)
}
