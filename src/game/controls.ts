// The clocks a game can be played with. No DOM.
import type { TimeControl } from '../types'

const control = (seconds: number, increment: number): TimeControl => ({ baseMs: seconds * 1000, incrementMs: increment * 1000 })

export const TIME_CONTROLS: Record<string, TimeControl> = {
  '1+0': control(60, 0),
  '2+1': control(120, 1),
  '3+0': control(180, 0),
  '3+2': control(180, 2),
  '5+0': control(300, 0),
  '5+3': control(300, 3),
  '10+0': control(600, 0),
  '10+5': control(600, 5),
  '15+10': control(900, 10),
  '30+0': control(1800, 0),
  'No clock': control(0, 0),
}
export const CUSTOM = 'Custom'

/** Starting times the custom slider steps through, in seconds. */
export const CUSTOM_SECONDS = [15, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600, 900, 1200, 1500, 1800, 2700, 3600, 5400]
/** Extra seconds per move the other slider steps through. */
export const CUSTOM_INCREMENTS = [0, 1, 2, 3, 5, 10, 15, 20, 30]

/** The clock for a choice on the form. The numbers are positions on the two custom sliders. */
export function chosenControl(choice: string, seconds: number, increment: number): TimeControl {
  if (choice !== CUSTOM) return TIME_CONTROLS[choice] ?? TIME_CONTROLS['5+0']
  const pick = (list: number[], at: number) => list[Math.max(0, Math.min(list.length - 1, Math.round(at) || 0))]
  return control(pick(CUSTOM_SECONDS, seconds), pick(CUSTOM_INCREMENTS, increment))
}

/** For example "45 sec + 1" or "7 min + 5". */
export function controlLabel({ baseMs, incrementMs }: TimeControl) {
  if (!baseMs) return 'No clock'
  const seconds = baseMs / 1000
  const base = seconds < 60 ? `${seconds} sec` : `${seconds / 60} min`
  return incrementMs ? `${base} + ${incrementMs / 1000}` : base
}
