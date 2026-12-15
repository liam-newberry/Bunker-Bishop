// Sound effects made in code, so there are no audio files to license.
import { getPref, setPref } from './prefs'
let context: AudioContext | undefined

function audio() {
  context ??= new AudioContext()
  void context.resume()
  return context
}

const stored = getPref('volume')
/** 0 is off, 1 is full. */
export let volume = stored === undefined ? 0.8 : Number(stored)

export function setVolume(to: number) {
  volume = to
  setPref('volume', String(to))
}

/** Browsers only allow sound after a click or key press. */
export function unlockSound() {
  for (const event of ['pointerdown', 'keydown']) addEventListener(event, () => audio(), { once: true })
}

export type Sound = 'move' | 'capture' | 'castle' | 'check' | 'mate' | 'low'

export function soundFor(san: string): Sound {
  if (san.endsWith('#')) return 'mate'
  if (san.endsWith('+')) return 'check'
  if (san.startsWith('O-O')) return 'castle'
  return san.includes('x') ? 'capture' : 'move'
}

/** The samples of one sound. */
export function render(sound: Sound, rate: number) {
  const out = new Float32Array(Math.ceil(rate * 0.5))
  let seed = 1
  const noise = () => ((seed = (seed * 48271) % 2147483647) / 2147483647) * 2 - 1
  /** A sine that starts at `at` seconds and dies away over about `decay` seconds. */
  const ring = (at: number, hz: number, decay: number, volume: number) => {
    for (let i = Math.round(at * rate), t = 0; i < out.length; i++, t += 1 / rate)
      out[i] += volume * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / decay) * Math.min(1, t / 0.001)
  }
  /** A wooden piece set down: a very short scrape of noise and a dull body. */
  const knock = (at: number, hz: number, volume: number) => {
    let low = 0
    for (let i = Math.round(at * rate), t = 0; t < 0.03; i++, t += 1 / rate) {
      low += 0.35 * (noise() - low) // soften the hiss
      out[i] += volume * 0.8 * low * Math.exp(-t / 0.004)
    }
    ring(at, hz, 0.018, volume * 0.5)
    ring(at, hz * 2.7, 0.008, volume * 0.25)
  }

  if (sound === 'low') {
    ring(0, 880, 0.05, 0.4)
    ring(0.14, 880, 0.05, 0.4)
  } else if (sound === 'capture') {
    knock(0, 320, 0.7)
    knock(0.018, 470, 0.6)
  } else if (sound === 'castle') {
    knock(0, 230, 0.7)
    knock(0.11, 260, 0.7)
  } else {
    knock(0, 230, 0.8)
    if (sound === 'check') ring(0.01, 1150, 0.035, 0.22)
    if (sound === 'mate') {
      ring(0.1, 440, 0.07, 0.25)
      ring(0.22, 330, 0.09, 0.25)
    }
  }
  return out
}

/** Plays the sound for a move written like `e4`, `Nxf3`, `O-O` or `Qh4#`. */
export const playMove = (san: string) => playSound(soundFor(san))

export function playSound(sound: Sound) {
  try {
    const ctx = audio()
    const samples = render(sound, ctx.sampleRate)
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
    buffer.copyToChannel(samples, 0)
    const source = new AudioBufferSourceNode(ctx, { buffer })
    source.connect(new GainNode(ctx, { gain: volume })).connect(ctx.destination)
    source.start()
  } catch {
    // No sound is fine; the game must carry on.
  }
}
