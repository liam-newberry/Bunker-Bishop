import { expect, it } from 'vitest'
import { fromPgn } from '../pgn/pgn'
import { ANY, bots, pick, times, type Entry } from './filters'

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
  expect(bots(games)).toEqual([['900', 'Bot 900'], ['1500', 'Bot 1500']])
})

it('narrows by result, seen from your side, and by bot', () => {
  expect(names({ result: 'win' })).toBe('d')
  expect(names({ result: 'loss' })).toBe('b')
  expect(names({ result: 'draw' })).toBe('a')
  expect(names({ result: 'unfinished' })).toBe('e')
  expect(names({ bot: '1500' })).toBe('d b')
  expect(names({ bot: '900', result: 'win' })).toBe('')
})

it('narrows by your color, leaving out games that are not yours', () => {
  expect(names({ color: 'white' })).toBe('e d a')
  expect(names({ color: 'black' })).toBe('b')
  expect(pick([entry('x', 'Ann', 'Ben', '1-0')], { ...ANY, color: 'white' }, {})).toEqual([])
})

it('narrows by clock and offers only those you have played', () => {
  const timed = (name: string, control: string): Entry => ({ name, game: fromPgn(`[White "You"]\n[Black "Bot (900)"]\n[TimeControl "${control}"]\n\n1. e4 *`) })
  const list = [timed('rapid', '600'), timed('bullet', '60'), timed('none', '-'), { name: 'broken' }]
  expect(times(list)).toEqual(['Bullet', 'Rapid', 'No clock'])
  expect(pick(list, { ...ANY, time: 'Bullet' }, {}).map((g) => g.name)).toEqual(['bullet'])
  expect(pick(list, { ...ANY, time: 'No clock' }, {}).map((g) => g.name)).toEqual(['none'])
})

it('lists characters by name, before the other bots', () => {
  const list = [entry('1', 'You', 'Bot Rosie (1000)', '*'), entry('2', 'You', 'Bot (1000)', '*'), entry('3', 'Bot Pip (600)', 'You', '*'), entry('4', 'You', 'Bot (1040)', '*')]
  expect(bots(list)).toEqual([['Pip', 'Pip (600)'], ['Rosie', 'Rosie (1000)'], ['1000', 'Bot 1000']])
  expect(pick(list, { ...ANY, bot: 'Rosie' }, {}).map((g) => g.name)).toEqual(['1'])
  expect(pick(list, { ...ANY, bot: '1000' }, {}).map((g) => g.name)).toEqual(['2', '4'])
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
