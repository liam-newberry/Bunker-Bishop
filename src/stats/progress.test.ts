import { expect, test } from 'vitest'
import type { Ledger } from '../rated/rating'
import type { Entry } from './breakdown'
import { accuracyLine, change, mainRating, verdict } from './progress'
import type { Played } from './stats'

const ten = (value: number) => Array<number>(10).fill(value)
const played = (count: number) => Array.from({ length: count }, (): Played => ({ date: '2026.01.01', botElo: 1500, score: 1, rating: 1500 }))
const rated = (...counts: [clock: 'Blitz' | 'Rapid', count: number][]) =>
  ({ rating: 1200, games: counts.flatMap(([clock, count]) => played(count).map((p) => ({ ...p, opponent: 'X', change: 1, clock }))) }) as Ledger

test('compares the last ten games with the ten before, once there are twenty', () => {
  expect(change([...ten(1), ...ten(60), ...ten(63.5)])).toBe(3.5)
  expect(change([...ten(60), ...ten(63)].slice(1))).toBeUndefined()
})

test('shows the clock played most lately, or the estimate until it has ten games', () => {
  expect(mainRating(played(30), rated(['Rapid', 40], ['Blitz', 15]))).toMatchObject({ name: 'Blitz Elo', games: { length: 15 } })
  expect(mainRating(played(30), rated(['Blitz', 9]))!.name).toBe('Estimated rating')
  expect(mainRating([], rated(['Blitz', 1]))!.name).toBe('Blitz Elo') // the saved games were deleted
  expect(mainRating([])).toBeUndefined()
})

test('smooths accuracy over ten games, oldest first, skipping games without a review', () => {
  const entry = (accuracy?: number) => ({ summary: { accuracy } }) as Entry
  expect(accuracyLine([entry(90), entry(), entry(70)])).toEqual({ each: [70, 90], line: [70, 80] })
  expect(accuracyLine([...ten(80), 20].map(entry)).line.at(-1)).toBe(80)
})

test('says it in words', () => {
  expect(verdict()).toBeUndefined()
  expect(verdict(40, 0.5)).toBe('You’re getting better')
  expect(verdict(5, 2)).toBe('You’re getting better')
  expect(verdict(40)).toBe('Your rating is going up') // too few reviewed games to say more
  expect(verdict(-5, 1)).toBe('Holding steady')
  expect(verdict(-30)).toBe('A dip lately')
  expect(verdict(30, -4)).toBe('Your rating is up, your accuracy is down')
})
