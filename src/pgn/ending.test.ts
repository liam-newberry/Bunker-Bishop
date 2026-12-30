import { expect, it } from 'vitest'
import { lostOnTime, markTimeout, saysTimeout } from './ending'
import { fromPgn, toPgn } from './pgn'

it('keeps a loss on time through its file', () => {
  const game = fromPgn('[White "You"]\n[Black "Bot (900)"]\n[Result "0-1"]\n\n1. e4 e5 0-1')
  expect(toPgn(game)).not.toContain('Termination')
  markTimeout(game)
  expect(toPgn(game)).toContain('[Termination "Time forfeit"]')
  expect(lostOnTime(fromPgn(toPgn(game)))).toBe(true)
})

it('knows what the sites write', () => {
  expect(['Time forfeit', 'Ann won on time'].map(saysTimeout)).toEqual([true, true])
  expect(['Normal', 'Ann won by resignation', 'Ann won by checkmate', undefined].map(saysTimeout)).toEqual([false, false, false, false])
})
