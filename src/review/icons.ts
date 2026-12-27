// Our own icons for the move grades, drawn here (not copied from any site).
import type { Label } from './classify'

const dot = (x: number, y = 73) => `<circle cx="${x}" cy="${y}" r="5.6" fill="#fff"/>`
const line = (d: string, width = 8.5) =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const bang = (x: number) => line(`M${x} 27V54`, 9) + dot(x)
const query = (x: number) => line(`M${x - 11} 36c0-14 23-14 22 0 0 9-11 9-11 19`, 8) + dot(x)

const ICONS: Record<Label, [color: string, art: string]> = {
  brilliant: ['#16a79f', bang(38) + bang(62)],
  great: ['#4a86d6', bang(50)],
  best: ['#5ea04a', '<path fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round" d="M50 22l7.5 16.5 18 2-13.4 12.2 3.8 17.8L50 61.3 34.1 70.5l3.8-17.8L24.5 40.5l18-2z"/>'],
  excellent: ['#3fa05a', line('M20 53l14 14 24-29', 8) + line('M47 66l2 2 29-34', 8)],
  good: ['#7d9b8c', line('M27 53l16 16 30-35', 9)],
  book: ['#a98765', '<path fill="#fff" d="M21 30q16-5 27 5v38q-11-8-27-3zM79 30q-16-5-27 5v38q11-8 27-3z"/>'],
  forced: ['#7f8894', line('M37 46v-9a13 13 0 0 1 26 0v9', 7.5) + '<rect x="28" y="45" width="44" height="31" rx="6" fill="#fff"/><path d="M50 57v7" stroke="#7f8894" stroke-width="7" stroke-linecap="round"/>'],
  inaccuracy: ['#cf9a14', `<g transform="translate(-4 0)">${query(38)}${bang(72)}</g>`],
  mistake: ['#e0802c', query(50)],
  miss: ['#d4605f', line('M33 33l34 34M67 33L33 67', 9.5)],
  blunder: ['#cc3b36', query(33) + query(67)],
}

/** Mixes a #rrggbb color toward white (amount > 0) or black (amount < 0). */
function mix(hex: string, amount: number) {
  const to = amount < 0 ? 0 : 255
  const k = Math.abs(amount)
  const part = (i: number) => Math.round(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) * (1 - k) + to * k)
  return `#${[0, 1, 2].map((i) => part(i).toString(16).padStart(2, '0')).join('')}`
}

/** The icon's shapes in a 100 x 100 box, for drawing onto the board: a flat disc with a soft gradient and a fine inner ring. */
export const iconShapes = (cls: Label) => {
  const [color, art] = ICONS[cls]
  const id = `grade-${cls}`
  return (
    `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(color, 0.1)}"/>` +
    `<stop offset="1" stop-color="${mix(color, -0.09)}"/></linearGradient>` +
    `<linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/>` +
    `<stop offset="0.5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>` +
    `<circle cx="50" cy="50" r="48" fill="${mix(color, -0.32)}"/>` +
    `<circle cx="50" cy="50" r="46.8" fill="url(#${id})"/>` +
    `<circle cx="50" cy="50" r="45.6" fill="none" stroke="url(#${id}r)" stroke-width="1.6"/>` +
    `<g style="filter:drop-shadow(0 1.5px 1px rgba(0,0,0,.22))">${art}</g>`
  )
}

/** A standalone icon. Hidden from screen readers: the grade is written beside it. */
export const icon = (cls: Label) =>
  `<svg class="grade" viewBox="0 0 100 100" aria-hidden="true">${iconShapes(cls)}</svg>`
