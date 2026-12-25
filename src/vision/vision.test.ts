import { expect, it } from 'vitest'
import { isJump, jumps, loose, nextLoose, nextSquare, nextTarget } from './vision'

it('finds pieces that are attacked and not protected, on both sides', () => {
  // The rook hits a loose bishop and a pawn its king guards. The bishop hits a pawn the white king guards.
  expect(loose('8/8/8/8/R2b2pk/8/5PK1/8 w - - 0 1')).toEqual(['d4'])
  expect(loose('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1')).toEqual(['d5'])
  expect(loose('4k3/3r4/8/8/8/8/8/3RK3 w - - 0 1')).toEqual([]) // both kings stand guard
  expect(loose('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toEqual([])
})
it('gives positions with something to find', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  expect(nextLoose([start, '4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1'])).toMatchObject({ answers: ['d5'] })
  expect(nextLoose([start])).toBeUndefined()
  expect(nextLoose([])).toBeUndefined()
})
it('counts knight jumps', () => {
  expect(jumps('a1', 'a1')).toBe(0)
  expect(jumps('g1', 'f3')).toBe(1)
  expect(jumps('a1', 'b2')).toBe(4)
  expect(jumps('a1', 'h8')).toBe(6)
  expect([isJump('g1', 'f3'), isJump('g1', 'g3')]).toEqual([true, false])
  for (let i = 0; i < 100; i++) expect([2, 3, 4]).toContain(jumps('d4', nextTarget('d4')))
})
it('does not ask for the same square twice running', () => {
  for (let i = 0; i < 200; i++) expect(nextSquare('e4')).not.toBe('e4')
})
