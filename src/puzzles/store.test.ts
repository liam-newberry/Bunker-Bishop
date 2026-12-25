import { expect, it } from 'vitest'
import { isSaved } from './store'

it('knows a usable file from a damaged one', () => {
  const tried = { id: 'a', date: '2026.12.25', botElo: 1300, score: 1, rating: 1232 }
  expect(isSaved({ rating: 1232, tries: [tried] })).toBe(true)
  for (const bad of [null, { rating: 1200 }, { rating: 1200, tries: [null] }, { rating: 1200, tries: [{ ...tried, score: 'x' }] }]) expect(isSaved(bad)).toBe(false)
})
