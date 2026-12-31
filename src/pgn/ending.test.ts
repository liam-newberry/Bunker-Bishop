import { expect, it } from 'vitest'
import { lostOnTime, markEnding, saysTimeout } from './ending'
import { fromPgn, toPgn } from './pgn'

it('keeps a loss on time through its file', () => {
  const game = fromPgn('[White "You"]\n[Black "Bot (900)"]\n[Result "0-1"]\n\n1. e4 e5 0-1')
  expect(toPgn(game)).not.toContain('Termination')
  markEnding(game, true)
  expect(toPgn(game)).toContain('[Termination "Time forfeit"]')
  expect(lostOnTime(fromPgn(toPgn(game)))).toBe(true)
  // Any other ending is known too, and only an old game says nothing.
  markEnding(game, false)
  expect(toPgn(game)).toContain('[Termination "Normal"]')
  expect(lostOnTime(fromPgn(toPgn(game)))).toBe(false)
})

it('knows what the sites write', () => {
  expect(['Time forfeit', 'Ann won on time'].map((t) => saysTimeout(t))).toEqual([true, true])
  expect(['Normal', 'Ann won by resignation', 'Ann won by checkmate'].map((t) => saysTimeout(t))).toEqual([false, false, false])
})
