// What the Play button will start, in a few words. No DOM.
import type { TimeControl } from '../types'
import { timeLabel } from './controls'

export interface Setup {
  /** A named bot, if one is picked. */
  name?: string
  elo: number
  style: string
  color: string // as on the form: White, Random or Black
  coach: boolean
  control: TimeControl
  /** Set for a rated game: which Elo counts, and what it is once loaded. */
  rated?: { clock: string; rating?: number }
}

const clockText = ({ baseMs, incrementMs }: TimeControl) =>
  baseMs ? `${timeLabel(baseMs)}${incrementMs ? ` + ${timeLabel(incrementMs)}` : ''}` : 'No clock'

export function setupLine({ name, elo, style, color, coach, control, rated }: Setup): { title: string; details: string } {
  if (rated) return { title: 'Someone near your Elo', details: [[rated.clock, rated.rating].filter(Boolean).join(' '), clockText(control)].join(' · ') }
  return {
    title: `${name ?? (coach ? 'Coach' : 'Bot')} (${elo})`,
    details: [
      !name && style !== 'Human' && style,
      color === 'Random' ? 'Random color' : `You play ${color}`,
      clockText(control),
    ].filter(Boolean).join(' · '),
  }
}
