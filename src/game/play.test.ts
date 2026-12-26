import { expect, it, vi } from 'vitest'
import { botTakesDraw } from './draw'
import { Game } from './game'

it('takes a draw only late on, when not ahead', () => {
  expect([botTakesDraw(0, 10), botTakesDraw(200, 60), botTakesDraw(0, 60), botTakesDraw(-300, 60)]).toEqual([false, false, true, true])
})

it('plays without a clock: no flag, and the bot answers quickly', async () => {
  vi.useFakeTimers()
  const bot = { load: async () => {}, move: async () => ({ uci: 'e2e4', probabilities: { e2e4: 1 }, thinkMs: 60_000 }) }
  const game = new Game(
    { playerColor: 'black', playerElo: 1500, botElo: 1500, timeControl: { baseMs: 0, incrementMs: 0 } },
    bot, () => {}, () => {}, // with one legal move there is nothing to think about
  )
  await vi.advanceTimersByTimeAsync(300)
  expect([game.over, game.record.moves.length]).toEqual([false, 0])
  await vi.advanceTimersByTimeAsync(200)
  expect([game.over, game.record.moves.length]).toEqual([false, 1])
  game.agreeDraw()
  expect([game.record.result, game.reason]).toEqual(['1/2-1/2', 'agreement'])
  game.close()
  vi.useRealTimers()
})
