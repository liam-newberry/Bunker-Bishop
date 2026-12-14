// How long the bot thinks, drawn from how long people really took (see
// scripts/build-timing.py), leaning shorter when the move is obvious.
import type { ThinkInput, ThinkTime } from '../types'
import data from './table.json'

const table = data as Record<string, number[]>

const moveBand = (n: number) => {
  const band = [5, 10, 20, 30, 45].findIndex((top) => n <= top)
  return band < 0 ? 5 : band
}
const clockBand = (fraction: number) => (fraction > 0.5 ? 0 : fraction > 0.2 ? 1 : 2)

/** The most specific group that has enough games. */
function lookup({ elo, timeControl, clockMs, ply }: ThinkInput) {
  const control = `${timeControl.baseMs / 1000}+${timeControl.incrementMs / 1000}`
  const rating = Math.min(2600, Math.max(600, Math.floor(elo / 200) * 200))
  const move = moveBand(Math.floor(ply / 2) + 1)
  const clock = clockBand(clockMs / timeControl.baseMs)
  return (
    table[`${control}|${rating}|${move}|${clock}`] ??
    table[`${control}|${move}|${clock}`] ??
    table[`${control}|${move}`] ??
    table[control]
  )
}

/** 0 when one move is certain, 1 when the choice is wide open. */
const difficulty = (probabilities: Record<string, number>) =>
  Math.min(1, -Object.values(probabilities).reduce((h, p) => h + (p ? p * Math.log(p) : 0), 0) / 2)

export function createThinkTime(random: () => number = Math.random): ThinkTime {
  return (input) => {
    const quantiles = lookup(input) ?? [1, 1, 2, 2, 3, 3, 4, 5, 7, 10]
    // An exponent over 1 leans the draw toward quick moves, under 1 toward slow.
    const at = random() ** (3 ** (1 - 2 * difficulty(input.probabilities))) * (quantiles.length - 1)
    const low = Math.floor(at)
    const high = quantiles[Math.min(low + 1, quantiles.length - 1)]
    const seconds = quantiles[low] + (high - quantiles[low]) * (at - low)
    // The data is in whole seconds; nobody moves in no time at all.
    const ms = Math.max(0.3 + random() * 0.5, seconds) * 1000
    return Math.min(ms, input.clockMs / 3)
  }
}

export const thinkTime = createThinkTime()
