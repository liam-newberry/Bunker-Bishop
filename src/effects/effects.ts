// Short bursts of motion on the board and at the end of a game. Decoration only: nothing
// waits for them, and they are skipped when the Mac or our own setting asks for less motion.
import './effects.css'

export const effectsOn = () =>
  document.body.dataset.effects !== 'Off' && !matchMedia('(prefers-reduced-motion: reduce)').matches

export type Effect = 'capture' | 'promote' | 'mate'

/** What a move deserves, read from how it is written, for example "exd8=Q#". */
export const effectFor = (san: string): Effect | undefined =>
  san.endsWith('#') ? 'mate' : san.includes('=') ? 'promote' : san.includes('x') ? 'capture' : undefined

/** The middle of a square, in percent of the board. */
export function centre(square: string, flipped: boolean) {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  return { x: ((flipped ? 7 - file : file) + 0.5) * 12.5, y: ((flipped ? rank : 7 - rank) + 0.5) * 12.5 }
}

const PIECES: Record<Effect, number> = { capture: 8, promote: 12, mate: 18 }

/** Plays an effect on one square of `board`. */
export function burst(board: HTMLElement, square: string, kind: Effect, flipped: boolean) {
  if (!effectsOn()) return
  const { x, y } = centre(square, flipped)
  const layer = document.createElement('div')
  layer.className = `burst ${kind}`
  layer.style.setProperty('--x', `${x}%`)
  layer.style.setProperty('--y', `${y}%`)
  layer.append(document.createElement('b'))
  const count = PIECES[kind]
  const reach = board.clientWidth * (kind === 'capture' ? 0.075 : kind === 'promote' ? 0.11 : 0.2)
  for (let n = 0; n < count; n++) {
    const bit = document.createElement('i')
    const angle = ((n + Math.random() * 0.6) / count) * 2 * Math.PI
    const far = reach * (0.7 + Math.random() * 0.5)
    bit.style.setProperty('--dx', `${Math.cos(angle) * far}px`)
    bit.style.setProperty('--dy', `${Math.sin(angle) * far}px`)
    layer.append(bit)
  }
  board.append(layer)
  setTimeout(() => layer.remove(), 1200)
}

const PAPER = ['var(--gold)', '#2fd6c3', '#6da8ff', '#ff8f8f', '#f1f0ec']
let party: HTMLElement | undefined

/** Confetti over the whole window, for a win. */
export function confetti() {
  endConfetti()
  if (!effectsOn()) return
  const layer = (party = document.createElement('div'))
  layer.className = 'confetti'
  for (let n = 0; n < 70; n++) {
    const bit = document.createElement('i')
    const set = (name: string, value: string) => bit.style.setProperty(name, value)
    set('left', `${Math.random() * 100}%`)
    set('background', PAPER[n % PAPER.length])
    set('--drift', `${(Math.random() - 0.5) * 160}px`)
    set('--turn', `${(Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 720)}deg`)
    set('animation-duration', `${1.9 + Math.random() * 1.6}s`)
    set('animation-delay', `${Math.random() * 0.7}s`)
    layer.append(bit)
  }
  // As a popover it shows above the game-over pop-up. Older systems draw it behind.
  if ('popover' in layer) layer.popover = 'manual'
  document.body.append(layer)
  layer.showPopover?.()
  setTimeout(() => layer.remove(), 4500)
}

export function endConfetti() {
  party?.remove()
  party = undefined
}
