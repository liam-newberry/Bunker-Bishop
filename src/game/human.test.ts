import { expect, it, vi } from 'vitest'
import type { Clock } from '../bot/encode'
import { Game } from './game'
import { handSpeed, modelElo, pressureElo, resigns } from './human'

const five = { baseMs: 300_000, incrementMs: 0 }

it('plays weaker only when time is short', () => {
  expect([200_000, 60_000, 30_000, 0].map((ms) => pressureElo(1500, ms, five))).toEqual([1500, 1500, 1250, 1000])
  expect(pressureElo(800, 0, five)).toBe(600)
  expect(pressureElo(1500, 0, { baseMs: 0, incrementMs: 0 })).toBe(1500)
})

it('tells the model what happened and what the clock says, and plays weaker once it is nearly gone', async () => {
  vi.useFakeTimers()
  const asked: unknown[] = []
  const bot = {
    load: async () => {},
    move: async (_fen: string, elo: number, _player: number, before?: string[], clock?: Clock) => {
      asked.push([elo, before?.length, clock])
      return { uci: 'e7e5', probabilities: { a: 1, b: 0 }, thinkMs: 290_000 }
    },
  }
  const options = { playerColor: 'white', playerElo: 1500, botElo: 1500, timeControl: five } as const
  const game = new Game(options, bot, () => {}, () => {})
  game.playerMove('e2e4')
  await vi.advanceTimersByTimeAsync(99_000)
  expect(game.record.moves).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(1_000) // no think takes more than a third of the clock
  expect(game.record.moves).toHaveLength(2)
  game.close()
  game.record.moves[1].clockMs = 10_000
  const later = new Game(options, bot, () => {}, () => {}, game.record)
  later.playerMove('d2d4')
  await vi.advanceTimersByTimeAsync(0)
  expect(asked).toEqual([[1500, 1, { ...five, leftMs: 300_000 }], [modelElo(1083), 3, { ...five, leftMs: 10_000 }]])
  later.close()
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
    { load: async () => {}, move: async () => ({ uci: 'e2e4', probabilities: { e2e4: 0.6, d2d4: 0.4 }, thinkMs: 60_000 }) },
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

it('resigns about as often as people do, and hardly to someone short of time', () => {
  expect([0.5, 0.94, 0.95, 0.98].map((losing) => resigns(losing, 60_000))).toEqual([0, 0, 0.09, 0.18])
  expect(resigns(0.99, 10_000)).toBeCloseTo(0.06)
})

it('gives up a lost position in rated games only', async () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.01)
  const files = [...'abcdefgh']
  const mine = [...files.map((f) => `${f}2${f}3`), ...files.map((f) => `${f}3${f}4`)]
  const theirs = [...files.map((f) => `${f}7${f}6`), ...files.map((f) => `${f}6${f}5`)]
  let asked: number[][] = []
  const play = async (over: object, calmly = 0.99, { baseMs, incrementMs } = five, step = 400) => {
    let turn = 0
    asked = []
    const bot = {
      load: async () => {},
      move: async (_fen: string, elo: number, _player: number, _before?: string[], clock?: Clock) => {
        const asksAgain = turn >= 10 && clock?.leftMs === baseMs
        asked.push([elo, clock!.leftMs])
        return { uci: theirs[asksAgain ? 0 : turn++], probabilities: { a: 1, b: 0 }, losing: asksAgain ? calmly : 0.99 }
      },
    }
    const game = new Game({ playerColor: 'white', playerElo: 1500, botElo: 1500, timeControl: { baseMs, incrementMs }, ...over }, bot, () => {}, () => {})
    for (const uci of mine.slice(0, 11)) {
      game.playerMove(uci)
      await vi.advanceTimersByTimeAsync(step)
    }
    game.close()
    return [game.record.result, game.reason, game.record.moves.length]
  }
  const rated = { name: 'Sam', rating: 1500 }
  expect(await play({ rated })).toEqual(['1-0', 'resignation', 21])
  expect(await play({})).toEqual(['*', '', 22])
  expect(await play({ rated }, 0.5)).toEqual(['*', '', 22]) // only its clock is lost
  // Short of time it plays worse, but it gives up only what it would at full strength.
  expect((await play({ rated }, 0.99, { baseMs: 1450, incrementMs: 0 }, 120))[1]).toBe('resignation')
  const [hurried, calm] = asked.slice(-2)
  expect(hurried[0]).toBeLessThan(1500)
  expect(calm).toEqual([1500, 1450])
  vi.restoreAllMocks()
  vi.useRealTimers()
})
