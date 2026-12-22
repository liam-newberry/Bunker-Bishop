import { describe, expect, it } from 'vitest'
import type { ThinkInput, TimeControl } from '../types'
import { createThinkTime, nearest, thinkTime } from './timing'

const control = (base: number, inc: number): TimeControl => ({ baseMs: base * 1000, incrementMs: inc * 1000 })
const input: ThinkInput = { elo: 1500, timeControl: control(300, 0), clockMs: 250_000, ply: 30, probabilities: { a: 1 } }
const unclear = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`m${i}`, 0.05]))

/** Average over evenly spread random draws. */
function average(over: Partial<ThinkInput>) {
  let n = 0
  const think = createThinkTime(() => ((n++ % 97) + 0.5) / 97)
  return Array.from({ length: 500 }, () => think({ ...input, ...over })).reduce((a, b) => a + b) / 500
}

describe('thinkTime', () => {
  it('is never negative or more than a third of the clock', () => {
    for (const elo of [600, 1500, 2600])
      for (const [base, inc] of [[60, 0], [180, 2], [300, 0], [600, 0], [900, 10]])
        for (const clockMs of [0, 500, 5000, base * 1000])
          for (const ply of [0, 1, 20, 80, 300]) {
            const ms = thinkTime({ ...input, elo, timeControl: control(base, inc), clockMs, ply, probabilities: unclear })
            expect(ms).toBeGreaterThanOrEqual(0)
            expect(ms).toBeLessThanOrEqual(clockMs / 3)
          }
  })

  it('is quicker when the move is obvious', () => {
    expect(average({})).toBeLessThan(average({ probabilities: unclear }) / 2)
  })

  it('takes longer in longer games, and speeds up in the opening', () => {
    const rapid = { timeControl: control(600, 0), clockMs: 500_000 }
    const bullet = { timeControl: control(60, 0), clockMs: 50_000 }
    expect(average({ ...rapid, probabilities: unclear })).toBeGreaterThan(average({ ...bullet, probabilities: unclear }))
    expect(average({ ply: 2 })).toBeLessThan(average({ ply: 30 }))
  })

  it('fits clocks there is no data for to the nearest one there is', () => {
    expect(nearest(control(300, 0))).toEqual({ key: '300+0', scale: 1 })
    expect(nearest(control(180, 0)).key).not.toBe('60+0')
    const at = (base: number, inc: number) => average({ timeControl: control(base, inc), clockMs: base * 900, probabilities: unclear })
    // More time on the clock means more thinking, in order.
    const spread = [at(15, 0), at(60, 0), at(180, 0), at(420, 0), at(1800, 0)]
    expect(spread).toEqual([...spread].sort((a, b) => a - b))
  })

  it('can hurry when seconds are left', () => {
    const last = { timeControl: control(60, 0), clockMs: 1500, ply: 90 }
    expect(average(last)).toBeLessThanOrEqual(500)
  })
})
