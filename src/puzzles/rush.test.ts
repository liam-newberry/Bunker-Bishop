import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { clockText, createRush, difficulty } from './rush'
import type { Puzzle } from './puzzles'

vi.mock('../sound', () => ({ playSound: () => {} }))
const all: Puzzle[] = Array.from({ length: 300 }, (_, i) => ({ id: `p${i}`, fen: '', moves: [], rating: 400 + i * 8, themes: [] }))

/** Stands in for the page: every element just remembers what it was told. */
function setup(length = '3 min') {
  const made = new Map<string, any>()
  const element = (): any => ({ dataset: {}, classList: { toggle() {} }, setAttribute() {}, addEventListener() {}, children: [], replaceChildren(...c: any[]) { this.children = c } })
  const el = (id: string) => made.get(id) ?? (made.set(id, element()), made.get(id))
  vi.stubGlobal('document', { createElement: element, querySelector: (s: string) => ({ checked: s.includes(length) }) })
  let best: Record<string, number> = {}
  const loaded: Puzzle[] = []
  const rush = createRush(el, { load: (p) => void loaded.push(p), stop() {} }, { all: () => all, best: () => best, keep: (b) => (best = b) })
  rush.show()
  rush.start()
  const play = (right: boolean) => {
    rush.scored(loaded[loaded.length - 1], right)
    vi.advanceTimersByTime(700)
  }
  return { rush, el, loaded, play, best: () => best }
}
beforeEach(() => void vi.useFakeTimers())
afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()))

it('gets harder, and never repeats one', () => {
  const { loaded, play } = setup()
  for (let i = 0; i < 30; i++) play(true)
  expect(loaded[30].rating).toBeGreaterThan(loaded[0].rating + 1000)
  expect(new Set(loaded.map((p) => p.id)).size).toBe(31)
  expect(difficulty(500)).toBe(2800)
})
it('ends at three misses', () => {
  const { rush, play, el, best } = setup()
  for (const right of [true, false, true, false]) play(right)
  expect(rush.running).toBe(true)
  play(false)
  expect(rush.running).toBe(false)
  expect(el('ask').textContent).toBe('Three misses. You solved 2.')
  expect(el('results').children).toHaveLength(5)
  expect(best()).toEqual({ '3 min': 2 })
})
it('ends when time is up', () => {
  const { rush, el } = setup()
  vi.advanceTimersByTime(179_000)
  expect(rush.running).toBe(true)
  vi.advanceTimersByTime(1_100)
  expect(rush.running).toBe(false)
  expect(el('ask').textContent).toBe('Time is up. You solved 0.')
})
it('has no clock in Survival', () => {
  const { rush, play, best } = setup('Survival')
  play(true)
  vi.advanceTimersByTime(3_600_000)
  expect(rush.running).toBe(true)
  expect(best()).toEqual({ Survival: 1 })
})
it('keeps only a better score', () => {
  const { rush, play, best, el } = setup()
  for (const right of [true, true, false, false, false]) play(right)
  rush.start()
  for (const right of [true, false, false, false]) play(right)
  expect(best()).toEqual({ '3 min': 2 })
  expect(el('verdict').textContent).toBe('')
})
it('writes the clock', () => expect([180_000, 65_000, 9_440, -5].map(clockText)).toEqual(['3:00', '1:05', '0:09.4', '0:00.0']))
