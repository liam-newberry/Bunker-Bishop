import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Game } from './game'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const bot = { load: async () => {}, move: async () => ({ uci: 'e7e5', probabilities: { e7e5: 0.9, a7a6: 0.1 }, thinkMs: 1000 }) }
const start = (playerColor: 'white' | 'black' = 'white') =>
  new Game({ playerColor, playerElo: 1500, botElo: 1500, timeControl: { baseMs: 60_000, incrementMs: 0 } }, bot, () => {}, () => {})

it('stops the clock, and does not count the break', () => {
  const game = start()
  vi.advanceTimersByTime(5000)
  game.pause(true)
  vi.advanceTimersByTime(600_000) // far past the flag
  expect([game.paused, game.over, game.timeLeft('white')]).toEqual([true, false, 55_000])
  expect(game.playerMove('e2e4')).toBe(false)
  game.pause(false)
  vi.advanceTimersByTime(2000)
  expect(game.playerMove('e2e4')).toBe(true)
  expect(game.record.moves[0]).toMatchObject({ clockMs: 53_000, elapsedMs: 7000 })
  game.close()
})

it('can break more than once, and still loses on time afterwards', () => {
  const game = start()
  for (let i = 0; i < 2; i++) {
    game.pause(true)
    vi.advanceTimersByTime(90_000)
    game.pause(false)
    vi.advanceTimersByTime(20_000)
  }
  expect(game.timeLeft('white')).toBe(20_000)
  vi.advanceTimersByTime(21_000)
  expect([game.reason, game.timeLeft('white')]).toEqual(['time', 0])
})

it('waits for your turn', () => {
  const game = start('black')
  game.pause(true)
  expect(game.paused).toBe(false)
  game.close()
})

it('lets you resign during a break', () => {
  const game = start()
  vi.advanceTimersByTime(5000)
  game.pause(true)
  vi.advanceTimersByTime(50_000)
  game.resign()
  expect([game.paused, game.record.result, game.timeLeft('white')]).toEqual([false, '0-1', 55_000])
})

it('does not count time the computer was asleep, for either side', () => {
  const game = start()
  vi.advanceTimersByTime(5000)
  vi.setSystemTime(Date.now() + 3_600_000) // no timer ran in this hour
  vi.advanceTimersByTime(1000)
  expect([game.over, Math.round(game.timeLeft('white') / 1000)]).toEqual([false, 54])
  expect(game.playerMove('e2e4')).toBe(true)
  vi.setSystemTime(Date.now() + 3_600_000)
  vi.advanceTimersByTime(100)
  expect([game.over, Math.round(game.timeLeft('black') / 1000)]).toEqual([false, 60])
  game.close()
})
