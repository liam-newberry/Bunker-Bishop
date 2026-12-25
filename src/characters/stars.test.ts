import { expect, it } from 'vitest'
import type { Finished } from '../awards/awards'
import { fromPgn } from '../pgn/pgn'
import { STARS, stars } from './stars'

const played = (bot: string, { result = '1-0', clock = '-', accuracy = 0, extra = '' } = {}): Finished => ({
  game: fromPgn(`[White "You"]\n[Black "${bot}"]\n[Result "${result}"]\n[TimeControl "${clock}"]\n${extra}\n1. e4 e5 ${result}\n`),
  summary: { accuracy },
  brilliant: false,
})
const have = (games: Finished[], name = 'Biscuit') => stars(games)[name].map((s) => s.have)

it('gives a star for each goal met, in any game', () => {
  expect(have([])).toEqual([0, 0, 0])
  expect(have([played('Bot Biscuit (800)')])).toEqual([1, 0, 0])
  expect(have([played('Bot Biscuit (800)', { clock: '300+0' }), played('Bot Biscuit (800)', { accuracy: 80 })])).toEqual([1, 1, 1])
})

it('counts wins against that bot only', () => {
  const games = [
    played('Bot Biscuit (800)', { result: '0-1', clock: '300+0', accuracy: 99 }),
    played('Bot Biscuit (800)', { result: '1/2-1/2' }),
    played('Bot (800)', { accuracy: 99 }),
    played('Bot Rosie (1000)'),
  ]
  expect(have(games)).toEqual([0, 0, 0])
  expect(have(games, 'Rosie')).toEqual([1, 0, 0])
})

it('leaves out games begun from a position', () => {
  const extra = '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]'
  const game = fromPgn(`[White "You"]\n[Black "Bot Biscuit (800)"]\n[Result "1-0"]\n${extra}\n\n1. e4 1-0\n`)
  expect(have([{ game, brilliant: false }])).toEqual([0, 0, 0])
})

it('has 36 to win', () => {
  expect(STARS).toBe(36)
  expect(Object.values(stars([])).flat()).toHaveLength(STARS)
})
