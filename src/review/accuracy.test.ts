import { expect, it } from 'vitest'
import type { Evidenced } from './analyse'
import { winPercent } from './analyse'
import { gameAccuracy, overall } from './accuracy'

it('reads like Chess.com: flawless is 100, and the usual average comes down', () => {
  expect(overall(100)).toBe(100)
  expect([90, 80, 65].map((a) => Math.round(overall(a)))).toEqual([77, 58, 31])
  expect(overall(0)).toBe(0)
})

const best = (cp = 0, choices = 30) => ({ cls: 'best', winDrop: 0, choices, before: { cp, best: '' }, after: { cp: -cp, best: '' } }) as Evidenced
const move = (cp: number, after: number, choices = 30) =>
  ({ cls: 'good', winDrop: Math.max(0, winPercent(cp) - winPercent(after)), choices, before: { cp, best: '' }, after: { cp: -after, best: '' } }) as Evidenced

it('gives the best moves 100 and a game of blunders next to nothing', () => {
  expect(gameAccuracy([best(), best(900), best(-900)])).toBe(100)
  expect(gameAccuracy(Array.from({ length: 10 }, () => move(0, -3000)))).toBeLessThan(15)
})

it('never rewards a worse move', () => {
  for (const cp of [-10000, -900, -200, 0, 60, 400, 1500, 10000])
    for (const choices of [1, 2, 30, 60])
      for (const others of [[], [best()], [move(0, -500)], [best(800), move(100, 50), move(50, -900)]]) {
        const list = [10000, 3000, 1500, 600, 300, 100, 50, 20, 0, -20, -50, -100, -300, -600, -1500, -3000, -10000]
          .filter((after) => after <= cp + 50)
          .map((after) => gameAccuracy([...others, move(cp, after, choices)]))
        list.forEach((a, i) => i && expect(a).toBeLessThanOrEqual(list[i - 1] + 1e-9))
        expect(gameAccuracy([...others, best(cp, choices)])).toBeGreaterThanOrEqual((list[0] ?? 0) - 1e-9)
      }
})

it('copes with reviews saved without the two looks', () => {
  const old = (winDrop: number) => ({ cls: 'good', winDrop, cpWhite: 0 }) as Evidenced
  const [small, big] = [2, 30].map((drop) => gameAccuracy([old(0), old(drop)]))
  expect(big).toBeLessThan(small)
  expect(small).toBeLessThan(100)
})

it('charges nothing for a move that gave nothing away, whatever it is called', () => {
  for (const cls of ['book', 'excellent', 'good', 'great'] as const)
    expect(gameAccuracy([best(), { ...best(), cls, after: { cp: 5, best: '' } } as Evidenced])).toBe(100)
})
