import { expect, it } from 'vitest'
import { shortDate } from './dates'

it('writes days the short way', () => {
  expect(shortDate('2026.11.19', 2026)).toBe('Nov 19')
  expect(shortDate('2026.01.01', 2026)).toBe('Jan 1')
  expect(shortDate('2025.12.31', 2026)).toBe('Dec 31, 2025')
})
it('keeps what is known of other days', () => {
  expect(shortDate('????.??.??', 2026)).toBe('')
  expect(shortDate('2020.05.??', 2026)).toBe('2020.05')
  expect(shortDate('2020.13.40', 2026)).toBe('2020.13.40')
})
