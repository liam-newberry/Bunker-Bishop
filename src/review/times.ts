// How long each move took. No DOM: see timesView.ts.
import type { GameRecord } from '../types'

/** The time spent on each move in milliseconds, with gaps where the game doesn't say. Nothing if it never does. */
export function moveTimes({ moves, timeControl: { baseMs, incrementMs } }: GameRecord): (number | undefined)[] | undefined {
  const said = moves.some((m) => m.elapsedMs > 0)
  // Games from other places often have only the clock after each move.
  const clocks = baseMs + incrementMs > 0 && moves.some((m) => m.clockMs > 0)
  if (!said && !clocks) return
  // A file that times a move here and there says nothing about the others: a zero there is a gap, not a quick move.
  const kept = [0, 1].map((side) => {
    const mine = moves.filter((_, i) => i % 2 === side)
    return mine.filter((m) => m.elapsedMs > 0).length > mine.length / 2
  })
  return moves.map((m, i) => {
    if (m.elapsedMs) return m.elapsedMs
    if (!clocks) return kept[i % 2] ? 0 : undefined
    if (!m.clockMs) return
    // Sites differ on whether a first move earns the increment. It did if there is more than at the start.
    if (i < 2) return Math.max(0, baseMs + (m.clockMs > baseMs ? incrementMs : 0) - m.clockMs)
    return moves[i - 2].clockMs ? Math.max(0, moves[i - 2].clockMs + incrementMs - m.clockMs) : undefined
  })
}

/** Whether this little time left is trouble: the last tenth, at most half a minute, less if each move gives some back.
 *  A clock that starts at zero is always nearly empty, so it says nothing. */
export const shortOfTime = (leftMs: number, { baseMs, incrementMs }: GameRecord['timeControl']) =>
  leftMs > 0 && baseMs > 0 && leftMs < Math.max(3000, Math.min(30_000, baseMs / 10) - 2 * incrementMs)

/** What the player to move had left before each move. Worked out from the time spent where the game gives no clock. */
export function clocksBefore(game: GameRecord): number[] {
  const { baseMs, incrementMs } = game.timeControl
  const times = moveTimes(game)
  const left = [baseMs, baseMs]
  return game.moves.map((m, i) => {
    const before = left[i % 2]
    const spent = times?.[i]
    if (m.clockMs) left[i % 2] = m.clockMs
    else if (spent !== undefined) left[i % 2] = Math.max(0, before - spent) + incrementMs
    return before
  })
}

export function spoken(ms: number) {
  // Rounded first, so that 9.96 seconds is not called 10.0.
  const tenths = Math.round(ms / 100)
  if (tenths < 100) return `${(tenths / 10).toFixed(1)}s`
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}

/** The usual time for one side. The middle one, so a single long think doesn't hide the rest. */
export function typical(times: (number | undefined)[], parity: number) {
  const side = times.filter((t, i): t is number => t !== undefined && i % 2 === parity).sort((a, b) => a - b)
  return side[Math.floor(side.length / 2)]
}
