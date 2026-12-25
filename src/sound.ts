// Sound effects made in code, so there are no audio files to license.
import { getPref, setPref } from './prefs'
let context: AudioContext | undefined

/** An output that has been quiet this long is replaced before the next sound. */
const QUIET_MS = 15_000
let seen = { time: -1, at: 0 } // the context's own clock, to notice one that has stopped
let used = 0 // when it was made or last played something

function retire() {
  void context?.close().catch(() => {})
  context = undefined
}

/**
 * A working audio output. The web view's can die quietly while the app sits idle, after sleep or
 * a change of speakers, and still claim to be running. So an idle one is never trusted.
 */
function audio() {
  const now = Date.now() // unlike performance.now(), this also counts sleep
  const stuck = context?.state === 'running' && context.currentTime === seen.time && now - seen.at > 1000
  if (stuck || now - used > QUIET_MS || context?.state === 'closed' || (context?.state as string) === 'interrupted') retire()
  if (!context) {
    context = new AudioContext()
    used = now
  }
  if (context.state !== 'running') void context.resume().catch(() => {})
  seen = { time: context.currentTime, at: now }
  return context
}

const stored = getPref('volume')
/** 0 is off, 1 is full. */
export let volume = stored !== undefined && Number(stored) >= 0 && Number(stored) <= 1 ? Number(stored) : 0.8

export function setVolume(to: number) {
  volume = to
  setPref('volume', String(to))
}

/** Browsers only allow sound after a click or key press. */
export function unlockSound() {
  // Every click and key, so sound comes back if it was cut off.
  for (const event of ['pointerdown', 'keydown']) addEventListener(event, () => void audio(), { capture: true })
  // After sleep the old output is dead even if it claims to be running: start a new one.
  addEventListener('focus', retire)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && retire())
}

export type Sound = 'move' | 'capture' | 'castle' | 'check' | 'mate' | 'low' | 'brilliant'

export function soundFor(san: string): Sound {
  if (san.endsWith('#')) return 'mate'
  if (san.endsWith('+')) return 'check'
  if (san.startsWith('O-O')) return 'castle'
  return san.includes('x') ? 'capture' : 'move'
}

/** The samples of one sound. */
export function render(sound: Sound, rate: number) {
  const out = new Float32Array(Math.ceil(rate * (sound === 'brilliant' ? 1.5 : 0.5)))
  let seed = 1
  let phase = 0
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

  if (sound === 'brilliant') {
    // A deep boom, then a rising run of bells that ends in a bright chord.
    for (let i = 0, t = 0; t < 0.6; i++, t += 1 / rate) {
      const hz = 45 + 70 * Math.exp(-t / 0.08) // drops from about 115 Hz to 45 Hz
      phase += (2 * Math.PI * hz) / rate
      out[i] += 0.55 * Math.sin(phase) * Math.exp(-t / 0.22) * Math.min(1, t / 0.004, (0.6 - t) / 0.05)
    }
    knock(0, 140, 0.5)
    const bell = (at: number, hz: number, volume: number, decay = 0.32) => {
      ring(at, hz, decay, volume)
      ring(at, hz * 2.01, decay * 0.6, volume * 0.35)
      ring(at, hz * 3.97, decay * 0.3, volume * 0.15)
    }
    ;[523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((hz, n) => bell(0.12 + n * 0.075, hz, 0.22))
    for (const hz of [1046.5, 1318.5, 1568]) bell(0.55, hz, 0.2, 0.5)
  } else if (sound === 'low') {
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

/** Waits until the output is really running; a new one is tried once if it will not start. */
async function ready() {
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctx = audio()
    if (ctx.state === 'running') return ctx
    await Promise.race([ctx.resume().catch(() => {}), new Promise((done) => setTimeout(done, 400))])
    if ((ctx.state as string) === 'running') return ctx
    if (context === ctx) retire()
  }
  return audio()
}

export async function playSound(sound: Sound, again = true) {
  try {
    const ctx = await ready()
    const samples = render(sound, ctx.sampleRate)
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
    buffer.copyToChannel(samples, 0)
    const source = new AudioBufferSourceNode(ctx, { buffer })
    source.connect(new GainNode(ctx, { gain: volume })).connect(ctx.destination)
    source.start()
    used = Date.now()
    // If its clock does not move, nothing was heard: once more on a new output.
    const before = ctx.currentTime
    setTimeout(() => {
      if (!again || context !== ctx || ctx.currentTime !== before) return
      retire()
      void playSound(sound, false)
    }, 300)
  } catch (error) {
    console.warn('No sound:', error) // the game must carry on
  }
}
