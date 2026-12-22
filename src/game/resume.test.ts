import { makeFen } from 'chessops/fen'
import { expect, it } from 'vitest'
import { fromPgn, toPgn } from '../pgn/pgn'
import { Game, resumeOptions } from './game'

const never = { load: async () => {}, move: () => new Promise<never>(() => {}) }

it('carries on an unfinished game with its clocks', () => {
  const first = new Game(
    { playerColor: 'white', playerElo: 1500, botElo: 1500, timeControl: { baseMs: 300_000, incrementMs: 0 } },
    never, () => 0, () => {}, () => {},
  )
  first.playerMove('e2e4')
  first.close()
  first.record.moves[0].clockMs = 250_000
  const saved = fromPgn(toPgn(first.record))
  const options = resumeOptions(saved)!
  expect(options).toMatchObject({ playerColor: 'white', botElo: 1500 })
  const next = new Game(options, never, () => 0, () => {}, () => {}, saved)
  expect([next.timeLeft('white'), next.lastMove, next.playersTurn, next.record]).toEqual([250_000, 'e2e4', false, saved])
  expect(next.timeLeft('black')).toBeGreaterThan(299_000)
  next.close()
})

it('does not offer finished or imported games', () => {
  const game = fromPgn('[White "A"]\n[Black "B"]\n\n1. e4 *')
  expect(resumeOptions(game)).toBeUndefined()
})

it('plays from any position, takes moves back to it, and carries on after a reload', () => {
  const startFen = '4k3/8/8/8/8/8/4p3/4K2R b K - 3 40'
  const game = new Game(
    { playerColor: 'black', playerElo: 1500, botElo: 1500, timeControl: { baseMs: 0, incrementMs: 0 }, startFen },
    never, () => 0, () => {}, () => {},
  )
  expect([game.playersTurn, game.playerMove('e8d7')]).toEqual([true, true])
  const saved = fromPgn(toPgn(game.record))
  expect(resumeOptions(saved)).toMatchObject({ startFen, playerColor: 'black' })
  const next = new Game(resumeOptions(saved)!, never, () => 0, () => {}, () => {}, saved)
  expect(next.playersTurn).toBe(false)
  next.close()
  expect(game.takeBack()).toBe(true)
  expect(makeFen(game.pos.toSetup())).toBe(startFen)
  game.close()
})
