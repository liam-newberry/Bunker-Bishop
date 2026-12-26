import { expect, it } from 'vitest'
import type { ReviewedMove } from '../types'
import { findable, findsOf } from './finds'

it('says in plain words how many would find a move', () => {
  expect(findable('Qf2', [0.24, 0.52, 0.91])).toBe('Estimate: 1 in 4 beginners, 1 in 2 club players and 9 in 10 masters would find Qf2.')
  expect(findable('Bxh7+', [0.002, 0.07, 0.97])).toBe('Estimate: almost no beginners, 1 in 14 club players and nearly all masters would find Bxh7+.')
})

it('keeps only moves worth a word', () => {
  const reviewed = [{ cls: 'book' }, { cls: 'blunder' }, { cls: 'best' }, { cls: 'great' }] as ReviewedMove[]
  expect(findsOf(reviewed, [0.1, 0.2, 0.3, 0.4].map((p) => ({ move: [], best: [p, p, p] })))).toEqual({ 1: [0.2, 0.2, 0.2], 3: [0.4, 0.4, 0.4] })
})
