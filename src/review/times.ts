// How long each move took. No DOM: see timesView.ts.
import type { GameRecord } from '../types'

/** The time spent on each move in milliseconds, with gaps where the game doesn't say. Nothing if it never does. */
export function moveTimes({ moves, timeControl: { baseMs, incrementMs } }: GameRecord): (number | undefined)[] | undefined {
  const said = moves.some((m) => m.elapsedMs > 0)
  // Games from other places often have only the clock after each move.
  const clocks = baseMs > 0 && moves.some((m) => m.clockMs > 0)
  if (!said && !clocks) return
  return moves.map((m, i) => {
    if (m.elapsedMs || !clocks) return m.elapsedMs
    if (!m.clockMs) return
    // Sites differ on whether a first move earns the increment. It did if there is more than at the start.
    if (i < 2) return Math.max(0, baseMs + (m.clockMs > baseMs ? incrementMs : 0) - m.clockMs)
    return moves[i - 2].clockMs ? Math.max(0, moves[i - 2].clockMs + incrementMs - m.clockMs) : undefined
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
