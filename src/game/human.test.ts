import { expect, it, vi } from 'vitest'
import { Game } from './game'
import { handSpeed, modelElo, pressureElo, reflex } from './human'

const five = { baseMs: 300_000, incrementMs: 0 }
const took = { uci: 'c4d5', san: 'Bxd5', fenBefore: '', clockMs: 0, elapsedMs: 0 }

it('plays weaker only when time is short', () => {
  expect([200_000, 60_000, 30_000, 0].map((ms) => pressureElo(1500, ms, five))).toEqual([1500, 1500, 1250, 1000])
  expect(pressureElo(800, 0, five)).toBe(600)
  expect(pressureElo(1500, 0, { baseMs: 0, incrementMs: 0 })).toBe(1500)
})

it('hurries forced moves and take-backs', () => {
  expect([reflex('d8d5', 1, undefined), reflex('d8d5', 20, took), reflex('g8f6', 20, took)]).toEqual([0, 0.35, 1])
})

it('is weaker on its next move once the clock is nearly gone', async () => {
  vi.useFakeTimers()
  const asked: number[] = []
  const replies = ['e7e5', 'g8f6']
  const bot = {
    load: async () => {},
    move: async (_fen: string, elo: number) => (asked.push(elo), { uci: replies.shift()!, probabilities: { a: 1, b: 0 } }),
  }
  const game = new Game(
    { playerColor: 'white', playerElo: 1500, botElo: 1500, timeControl: { baseMs: 300_000, incrementMs: 0 } },
    bot, () => 290_000, () => {}, () => {},
  )
  game.playerMove('e2e4')
  await vi.advanceTimersByTimeAsync(290_500) // the bot thinks away all but 10 s
  game.playerMove('d2d4')
  await vi.advanceTimersByTimeAsync(0)
  expect(asked).toEqual([1500, modelElo(1083)])
  game.close()
  vi.useRealTimers()
})

it('moves faster with seconds left, but never instantly', () => {
  expect([60_000, 10_000, 5_000, 1_000].map(handSpeed)).toEqual([400, 400, 200, 120])
})

it('asks for weaker play at low ratings, to keep their mistakes', () => {
  expect([600, 1000, 1200, 1400, 2600].map(modelElo)).toEqual([400, 800, 1100, 1400, 2600])
})

it('takes a moment without a clock too, but never long', () => {
  vi.useFakeTimers()
  const game = new Game(
    { playerColor: 'black', playerElo: 1500, botElo: 1500, timeControl: { baseMs: 0, incrementMs: 0 } },
    { load: async () => {}, move: async () => ({ uci: 'e2e4', probabilities: { e2e4: 0.6, d2d4: 0.4 } }) },
    () => 60_000,
    () => {},
    () => {},
  )
  return vi.advanceTimersByTimeAsync(2000).then(async () => {
    expect(game.record.moves).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(700)
    expect(game.record.moves).toHaveLength(1)
    game.close()
    vi.useRealTimers()
  })
})
