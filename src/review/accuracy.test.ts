import { expect, it } from 'vitest'
import { overall } from './accuracy'

it('reads like Chess.com: flawless is 100, and the usual average comes down', () => {
  expect(overall(100)).toBe(100)
  expect([90, 80, 65].map((a) => Math.round(overall(a)))).toEqual([77, 58, 31])
  expect(overall(0)).toBe(0)
})
