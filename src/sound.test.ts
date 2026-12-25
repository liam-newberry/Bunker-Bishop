import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { playSound, render, soundFor } from './sound'

it('picks the sound from the move notation', () => {
  expect(['e4', 'Nxf3', 'O-O-O', 'Qh5+', 'Qxf7#'].map(soundFor)).toEqual(['move', 'capture', 'castle', 'check', 'mate'])
})

it('makes short sounds that are audible and do not clip', () => {
  for (const sound of ['move', 'capture', 'castle', 'check', 'mate', 'low', 'brilliant'] as const) {
    const samples = render(sound, 44100)
    const peak = samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0)
    expect(peak, sound).toBeGreaterThan(0.2)
    expect(peak, sound).toBeLessThan(1)
    expect(samples.length).toBeLessThanOrEqual(sound === 'brilliant' ? 66150 : 22050)
  }
})

describe('the audio output', () => {
  /** Outputs made so far. A dead one says it is running, but its clock stands still. */
  let made: { dead: boolean; closed: boolean; played: number }[]
  let nextIsDead = false
  let start = Date.now()

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime((start += 3_600_000)) // whatever an earlier test left is long idle
    made = []
    class Output {
      state = 'running'
      sampleRate = 8000
      destination = {}
      dead = nextIsDead
      closed = false
      played = 0
      born = Date.now()
      constructor() { nextIsDead = false; made.push(this) }
      get currentTime() { return this.dead ? 0 : (Date.now() - this.born) / 1000 }
      createBuffer = () => ({ copyToChannel() {} })
      resume = async () => {}
      close = async () => void (this.closed = true)
    }
    vi.stubGlobal('AudioContext', Output)
    vi.stubGlobal('GainNode', class { connect() {} })
    vi.stubGlobal('AudioBufferSourceNode', class {
      constructor(private output: Output) {}
      connect = () => ({ connect() {} })
      start = () => void this.output.played++
    })
  })
  afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()))

  it('is kept while moves follow each other', async () => {
    for (let i = 0; i < 5; i++) {
      await playSound('move')
      await vi.advanceTimersByTimeAsync(5000)
    }
    expect(made.map((m) => m.played)).toEqual([5])
  })

  it('is replaced after sitting idle, even if it claims to be running', async () => {
    await playSound('move')
    await vi.advanceTimersByTimeAsync(600_000)
    await playSound('move')
    expect(made.map((m) => m.played)).toEqual([1, 1])
    expect(made[0].closed).toBe(true)
  })

  it('gets one more try when a sound was not heard', async () => {
    nextIsDead = true
    await playSound('move')
    await vi.advanceTimersByTimeAsync(1000)
    expect(made.map((m) => [m.dead, m.played])).toEqual([[true, 1], [false, 1]])
  })
})
