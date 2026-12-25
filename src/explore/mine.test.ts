import { describe, expect, it } from 'vitest'
import { fromPgn } from '../pgn/pgn'
import { add, createMine, movesAt, share, type Index } from './mine'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const game = (moves: string, result: string, white = 'You') => fromPgn(`[White "${white}"]\n[Black "${white === 'You' ? 'Bot (1500)' : 'You'}"]\n[Result "${result}"]\n\n${moves} ${result}`)

describe('your own moves', () => {
  const index: Index = new Map()
  for (const g of [game('1. e4 e5', '1-0'), game('1. e4 c5', '1/2-1/2'), game('1. d4 d5', '0-1'), game('1. e4 e5', '0-1', 'Bot (1500)'), game('1. c4 e5', '*'), { ...game('1. b4 e5', '1-0'), white: 'Someone' }]) add(index, g)

  it('are counted from your side, with the usual one first', () => {
    const found = movesAt(index, 'white', START)
    expect(found).toEqual([{ uci: 'e2e4', san: 'e4', won: 1, drawn: 1, lost: 0 }, { uci: 'd2d4', san: 'd4', won: 0, drawn: 0, lost: 1 }])
    expect(share(found[0])).toBe(75)
    expect(movesAt(index, 'black', START)).toEqual([{ uci: 'e2e4', san: 'e4', won: 1, drawn: 0, lost: 0 }])
  })
  it('know a position whichever way it came about', () => {
    const both: Index = new Map()
    add(both, game('1. d4 d5 2. c4 e6 3. Nc3', '1-0'))
    add(both, game('1. c4 e6 2. d4 d5 3. Nf3', '0-1'))
    expect(movesAt(both, 'white', 'rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3').map((t) => t.san)).toEqual(['Nc3', 'Nf3'])
  })
  it('count a repeated position once', () => {
    const one: Index = new Map()
    add(one, game('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6', '1/2-1/2'))
    expect(movesAt(one, 'white', START)[0].drawn).toBe(1)
  })
})

it('reads each game once, skips broken ones, and starts over when one is deleted', async () => {
  let read = 0
  const source = (key: string, moves: string) => ({ key, game: () => (read++, game(moves, '1-0')) })
  let all = [source('a', '1. e4 e5'), source('b', '1. d4 d5'), { key: 'c', game: () => { throw new Error('broken') } }]
  const mine = createMine(async () => all, async () => {})
  await Promise.all([mine.load(), mine.load()])
  await mine.load()
  expect(read).toBe(2)
  expect(mine.at('white', START)).toHaveLength(2)
  all = all.slice(1)
  await mine.load()
  expect(mine.at('white', START).map((t) => t.san)).toEqual(['d4'])
})
