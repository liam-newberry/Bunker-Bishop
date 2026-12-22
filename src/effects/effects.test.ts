import { expect, it } from 'vitest'
import { centre, effectFor } from './effects'

it('gives each move the one effect it deserves', () => {
  expect(['e4', 'Nxe5', 'exd8=Q', 'exd8=Q#', 'Qxf7#', 'O-O+', 'Rd8+'].map(effectFor)).toEqual([
    undefined, 'capture', 'promote', 'mate', 'mate', undefined, undefined,
  ])
})

it('finds a square from either side of the board', () => {
  expect(centre('a1', false)).toEqual({ x: 6.25, y: 93.75 })
  expect(centre('a1', true)).toEqual({ x: 93.75, y: 6.25 })
  expect(centre('h8', false)).toEqual({ x: 93.75, y: 6.25 })
})
