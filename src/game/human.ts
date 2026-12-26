// How the bot gets more human than its model alone, checked against what people gave away per move in
// 4,500 positions from real games, a third of them in time trouble.
import type { TimeControl } from '../types'

const WORST_DROP = 500 // rating points lost with the clock at zero
const LOWEST = 600 // the weakest the model plays

/** The strength to play at. The model knows its clock, but people slip even more than it expects. It falls once under a fifth of the time, at most a minute, is left. */
export function pressureElo(elo: number, clockMs: number, { baseMs }: TimeControl) {
  if (!baseMs) return elo
  const trouble = Math.min(60_000, baseMs / 5)
  const short = Math.max(0, 1 - clockMs / trouble)
  return Math.max(Math.min(LOWEST, elo), Math.round(elo - WORST_DROP * short))
}

/**
 * The rating to ask the model for. The bot skips the oddest moves, and at low ratings those are many
 * of the mistakes, so there it asks for somewhat weaker play. It goes with the cut in bot/encode.ts.
 */
export const modelElo = (elo: number) => Math.round(elo - 200 * Math.min(1, Math.max(0, (1400 - elo) / 400)))

/**
 * How likely a person is to resign on this turn, when `losing` is their chance to lose. Measured in 113,000 turns of
 * 2,500 real games, where it hardly depends on rating. Few give up on someone about to run out of time.
 */
export function resigns(losing: number, theirClockMs: number) {
  const chance = losing >= 0.98 ? 0.18 : losing >= 0.95 ? 0.09 : 0
  return theirClockMs < 20_000 ? chance / 3 : chance
}

/** The least time a move takes to make. Hands get faster in a scramble. */
export const handSpeed = (clockMs: number) => Math.max(120, Math.min(400, clockMs / 25))
