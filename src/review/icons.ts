// Our own icons for the move grades, drawn here (not copied from any site).
import type { MoveClass } from '../types'

const dot = (x: number, y = 74) => `<circle cx="${x}" cy="${y}" r="7" fill="#fff"/>`
const line = (d: string, width = 11) =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const bang = (x: number) => line(`M${x} 26V55`, 12) + dot(x)
const query = (x: number) => line(`M${x - 11} 35c0-15 24-15 23 0 0 10-12 9-12 21`, 10) + dot(x)

const ICONS: Record<MoveClass, [color: string, art: string]> = {
  brilliant: ['#12a5a0', bang(37) + bang(63)],
  great: ['#3f7fd0', bang(50)],
  best: ['#5e9c3f', '<path fill="#fff" d="M50 18l9 21 23 2-17 16 5 23-20-12-20 12 5-23-17-16 23-2z"/>'],
  excellent: ['#6aa84f', line('M17 52l15 15 27-31', 9) + line('M50 66l1 1 31-34', 9)],
  good: ['#7d9b6a', line('M26 52l17 17 32-36')],
  book: ['#a5825f', '<path fill="#fff" d="M20 28q17-6 28 5v42q-11-9-28-4zM80 28q-17-6-28 5v42q11-9 28-4z"/>'],
  inaccuracy: ['#d9a400', `<g transform="translate(-4 0)">${query(38)}${bang(72)}</g>`],
  mistake: ['#e07b24', query(50)],
  miss: ['#d9635f', line('M32 32l36 36M68 32L32 68', 12)],
  blunder: ['#c8342f', query(32) + query(68)],
}

/** The icon's shapes in a 100 x 100 box, for drawing onto the board. */
export const iconShapes = (cls: MoveClass) =>
  `<circle cx="50" cy="50" r="48" fill="${ICONS[cls][0]}"/>${ICONS[cls][1]}`

/** A standalone icon. Hidden from screen readers: the grade is written beside it. */
export const icon = (cls: MoveClass) =>
  `<svg class="grade" viewBox="0 0 100 100" aria-hidden="true">${iconShapes(cls)}</svg>`
