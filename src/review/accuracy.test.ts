import { expect, it } from 'vitest'
import type { Evidenced } from './analyse'
import { gameAccuracy, overall } from './accuracy'

it('reads like Chess.com: flawless is 100, and the usual average comes down', () => {
  expect(overall(100)).toBe(100)
  expect([90, 80, 65].map((a) => Math.round(overall(a)))).toEqual([77, 58, 31])
  expect(overall(0)).toBe(0)
})

const move = (accuracy: number, cp = 0) => ({ accuracy, cpWhite: 0, before: { cp, best: '' } }) as Evidenced

it('counts a move less the more decided the game was', () => {
  expect(gameAccuracy([move(100), move(100, 900)])).toBe(100)
  const [level, decided] = [0, 2000].map((cp) => gameAccuracy([move(60), move(100, cp)]))
  expect(decided).toBeLessThan(level)
  expect(gameAccuracy([move(60), move(100, -2000)])).toBe(decided) // lost or won, all the same
  expect(gameAccuracy([move(0, 10000)])).toBe(0)
})
