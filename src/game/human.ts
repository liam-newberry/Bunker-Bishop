// How the bot gets more human than its model alone: time trouble and reflex moves.
// These are rules of thumb of ours, not measured from games.
import type { MoveRecord, TimeControl } from '../types'

const WORST_DROP = 500 // rating points lost with the clock at zero
const LOWEST = 600 // the weakest the model plays

/** The strength to play at. It falls once under a fifth of the time, at most a minute, is left. */
export function pressureElo(elo: number, clockMs: number, { baseMs }: TimeControl) {
  if (!baseMs) return elo
  const trouble = Math.min(60_000, baseMs / 5)
  const short = Math.max(0, 1 - clockMs / trouble)
  return Math.max(Math.min(LOWEST, elo), Math.round(elo - WORST_DROP * short))
}

/**
 * The rating to ask the model for. The bot skips the oddest moves, and at low ratings those are many
 * of the mistakes, so there it asks for somewhat weaker play. Measured like the cut in bot/encode.ts.
 */
export const modelElo = (elo: number) => Math.round(elo - 200 * Math.min(1, Math.max(0, (1400 - elo) / 400)))

/** How much of the usual thinking a move needs: people take back almost without looking. */
export function reflex(uci: string, choices: number, previous: MoveRecord | undefined) {
  if (choices === 1) return 0 // nothing to decide
  const takesBack = previous?.san.includes('x') && previous.uci.slice(2, 4) === uci.slice(2, 4)
  return takesBack ? 0.35 : 1
}

/** The least time a move takes to make. Hands get faster in a scramble. */
export const handSpeed = (clockMs: number) => Math.max(120, Math.min(400, clockMs / 25))
