import { expect, it } from 'vitest'
import type { GameRecord } from '../types'
import { history, totals } from './stats'

const game = (white: string, black: string, result: GameRecord['result']): GameRecord => ({
  moves: ['w', 'b'].map((turn) => ({ uci: 'e2e4', san: 'e4', fenBefore: `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR ${turn} KQkq - 0 1`, clockMs: 0, elapsedMs: 0 })),
  timeControl: { baseMs: 0, incrementMs: 0 }, white, black, result, date: '2026.01.01',
})

it('counts only finished games against the bot, oldest first', () => {
  const played = history([
    game('Bot (1500)', 'You', '1-0'), // newest: a loss as black
    game('A', 'B', '1-0'), // imported
    game('You', 'Bot (1500)', '*'), // unfinished
    game('You', 'Bot (1500)', '1-0'), // oldest: a win
  ])
  expect(played.map((p) => [p.score, p.rating])).toEqual([[1, 1520], [0, 1499]])
  expect(totals(played)).toEqual({ games: 2, wins: 1, draws: 0, losses: 1 })
})

it('leaves out games that began from a position', () => {
  const custom = game('You', 'Bot (1500)', '1-0')
  custom.moves[0].fenBefore = '4k3/8/8/8/8/8/8/4K2R w K - 0 1'
  expect(history([custom, game('You', 'Bot (1500)', '0-1')])).toHaveLength(1)
})

it('leaves out a game you left before moving', () => {
  const left = game('Bot (1500)', 'You', '1-0')
  left.moves.pop() // only the bot has moved
  expect(history([left])).toHaveLength(0)
})
