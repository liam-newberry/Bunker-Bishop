import { expect, it } from 'vitest'
import { fromPgn } from '../pgn/pgn'
import { describe, splitGames } from './split'

const one = '[Event "Club"]\n[White "Ann"]\n[Black "Bo"]\n[Date "2020.05.??"]\n[Result "1-0"]\n\n1. e4 e5\n2. Nf3 1-0\n'
const two = '[White "Cy \\"The Rook\\""]\n[Black "?"]\n[Result "*"]\n\n1. d4 { a note\n[White "not a tag"]\nstill the note } d5 ; [Black "nor this"] {\n2. c4 *\n'

it('finds each game, and each can be read', () => {
  const games = splitGames(`\uFEFF${one}\n\n${two}\r\n${one.replaceAll('\n', '\r\n')}`)
  expect(games.length).toBe(3)
  expect(games.map((g) => fromPgn(g).moves.map((m) => m.san).join(' '))).toEqual(['e4 e5 Nf3', 'd4 d5 c4', 'e4 e5 Nf3'])
})

it('leaves a file with one game whole', () => {
  expect(splitGames(one).length).toBe(1)
  expect(splitGames('1. e4 e5 *').length).toBe(1)
  expect(splitGames('')).toEqual([])
})

it('copes with games that have no moves', () => {
  const empty = '[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1-0\n\n'
  expect(splitGames(empty + one).length).toBe(2)
})

it('describes a game from its tags', () => {
  expect(describe(one)).toMatchObject({ title: 'Ann vs Bo', about: '1-0  ·  2020.05  ·  Club' })
  expect(describe(two)).toMatchObject({ title: 'Cy "The Rook" vs ?', about: '*' })
  expect(describe('1. e4 *')).toMatchObject({ title: '? vs ?', about: '' })
})
