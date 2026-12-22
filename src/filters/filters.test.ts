import { expect, it } from 'vitest'
import { fromPgn } from '../pgn/pgn'
import { ANY, bots, pick, type Entry } from './filters'

const entry = (name: string, white: string, black: string, result: string, moves = '1. e4 e5'): Entry => ({
  name, game: fromPgn(`[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n\n${moves} ${result}`),
})
const games = [
  entry('e', 'You', 'Bot (900)', '*'),
  entry('d', 'You', 'Bot (1500)', '1-0', '1. e4 e5 2. Nf3'),
  { name: 'broken' },
  entry('b', 'Bot (1500)', 'You', '1-0', '1. e4'),
  entry('a', 'You', 'Bot (900)', '1/2-1/2'),
]
const details = { a: { accuracy: 80 }, b: { accuracy: 60 }, d: { accuracy: 95 } }
const names = (change: Partial<typeof ANY>) => pick(games, { ...ANY, ...change }, details).map((g) => g.name).join(' ')

it('leaves the list alone at first', () => {
  expect(names({})).toBe('e d broken b a')
  expect(bots(games)).toEqual(['900', '1500'])
})

it('narrows by result, seen from your side, and by bot', () => {
  expect(names({ result: 'win' })).toBe('d')
  expect(names({ result: 'loss' })).toBe('b')
  expect(names({ result: 'draw' })).toBe('a')
  expect(names({ result: 'unfinished' })).toBe('e')
  expect(names({ bot: '1500' })).toBe('d b')
  expect(names({ bot: '900', result: 'win' })).toBe('')
})

it('sorts, with games that lack the number last', () => {
  expect(names({ sort: 'oldest' })).toBe('a b broken d e')
  expect(names({ sort: 'best' })).toBe('d a b e broken')
  expect(names({ sort: 'worst' })).toBe('b a d e broken')
  expect(names({ sort: 'longest' })).toBe('d e a b broken')
  expect(names({ sort: 'shortest' })).toBe('b e a d broken')
})

it('does not disturb the list it was given', () => {
  names({ sort: 'oldest' })
  expect(games.map((g) => g.name).join(' ')).toBe('e d broken b a')
})
