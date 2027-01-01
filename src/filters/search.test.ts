import { expect, it } from 'vitest'
import { fromPgn } from '../pgn/pgn'
import { matcher, searchable } from './search'

const make = (white: string, black: string, result: string, opening: string, moves: string, date = '2026.12.28', clock = '180+2') =>
  searchable(fromPgn(`[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n[Date "${date}"]\n[TimeControl "${clock}"]\n\n${moves} ${result}`), opening)
const games = {
  french: make('You', 'Bot Pip (600)', '1-0', 'French Defense: Advance Variation', '1. e4 e6 2. d4 d5 3. e5'),
  winawer: make('You', 'Bot (1500)', '0-1', 'French Defense: Winawer Variation', '1. e4 e6 2. d4 d5 3. Nc3 Bb4', '2026.12.02', '60'),
  petrov: make('Bot (1500)', 'You', '*', "Petrov's Defense", '1. e4 e5 2. Nf3 Nf6', '2025.03.05', '600'),
  imported: make('White', 'Someone', '1/2-1/2', 'Grünfeld Defense', '1. d4 Nf6 2. c4 g6'),
}
const find = (typed: string) => Object.entries(games).filter(([, g]) => matcher(typed)(g)).map(([name]) => name).join(' ')

it('takes the words in any order', () => {
  expect(find('')).toBe('french winawer petrov imported')
  expect(find('pip french')).toBe('french')
  expect(find('French  PIP')).toBe('french')
  expect(find('pip petrov')).toBe('')
})

it('knows results, colors and clocks', () => {
  expect(find('win')).toBe('french')
  expect(find('lost as white')).toBe('winawer')
  expect(find('white')).toBe('french winawer imported') // a player may be called White
  expect(find('black')).toBe('petrov')
  expect(find('unfinished')).toBe('petrov')
  expect(find('bullet french')).toBe('winawer')
  expect(find('winaw')).toBe('winawer')
})

it('finds dates, with numbers meant whole', () => {
  expect(find('dec 28')).toBe('french imported')
  expect(find('dec 2')).toBe('winawer')
  expect(find('march')).toBe('petrov')
  expect(find('2026.12.02')).toBe('winawer')
  expect(find('1500')).toBe('winawer petrov')
})

it('finds moves in the order they were played', () => {
  expect(find('e4 e6 d4')).toBe('french winawer')
  expect(find('1.e4 e5 2. nf3')).toBe('petrov')
  expect(find('e6 e4')).toBe('')
  expect(find('bb4 french')).toBe('winawer')
  expect(find('nf')).toBe('petrov imported')
})

it('does not mind accents, apostrophes or odd signs', () => {
  expect(find('grunfeld')).toBe('imported')
  expect(find('Petrov’s')).toBe('petrov')
  expect(find('petrovs')).toBe('petrov')
  expect(find('(600)')).toBe('french')
  expect(find('[')).toBe('')
})

it('finds checks with or without the plus', () => {
  const sicilian = make('Ann', 'Bob', '*', 'Moscow Variation', '1. e4 c5 2. Nf3 d6 3. Bb5+ Nd7')
  const fits = ['bb5 nd7', 'Bb5+ Nd7', 'bb5', 'nf3+'].map((typed) => matcher(typed)(sicilian))
  expect(fits).toEqual([true, true, true, false])
})
