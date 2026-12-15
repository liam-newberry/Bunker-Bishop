// Sound effects made in code, so there are no audio files to license.
let context: AudioContext | undefined

function audio() {
  context ??= new AudioContext()
  void context.resume()
  return context
}

/** Browsers only allow sound after a click or key press. */
export function unlockSound() {
  for (const event of ['pointerdown', 'keydown']) addEventListener(event, () => audio(), { once: true })
}

function tone(hz: number, at: number, length: number, type: OscillatorType, volume: number) {
  const ctx = audio()
  const start = ctx.currentTime + at
  const osc = new OscillatorNode(ctx, { type, frequency: hz })
  const gain = new GainNode(ctx)
  gain.gain.setValueAtTime(volume, start)
  gain.gain.exponentialRampToValueAtTime(0.001, start + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(start)
  osc.stop(start + length)
}

/** A wooden knock: a low thud plus a click. */
function knock() {
  tone(180, 0, 0.09, 'sine', 0.5)
  tone(900, 0, 0.025, 'triangle', 0.2)
}

export type Sound = 'move' | 'check' | 'mate'
export const soundFor = (san: string): Sound => (san.endsWith('#') ? 'mate' : san.endsWith('+') ? 'check' : 'move')

/** Plays the sound for a move written like `e4`, `Qh5+` or `Qh4#`. */
export function playMove(san: string) {
  try {
    play(soundFor(san))
  } catch {
    // No sound is fine; the game must carry on.
  }
}

function play(sound: Sound) {
  knock()
  if (sound === 'check') {
    tone(660, 0.08, 0.12, 'triangle', 0.25)
    tone(880, 0.18, 0.18, 'triangle', 0.25)
  } else if (sound === 'mate') {
    ;[784, 622, 523, 392].forEach((hz, i) => tone(hz, 0.1 + i * 0.14, i === 3 ? 0.6 : 0.2, 'triangle', 0.3))
  }
}
