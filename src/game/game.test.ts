import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Bot, BotMove } from '../types'
import { Game, noteClock, notedClock, type GameOptions } from './game'

const options: GameOptions = {
  playerColor: 'white',
  playerElo: 1500,
  botElo: 1500,
  timeControl: { baseMs: 60_000, incrementMs: 2_000 },
}
// Two choices, as in a real position: a lone one would count as forced and be rushed.
const reply = (uci: string): BotMove => ({ uci, probabilities: { [uci]: 1, other: 0 } })
const scripted = (moves: string[]): Bot => ({ load: async () => {}, move: async () => reply(moves.shift()!) })
const start = (bot: Bot, over: Partial<GameOptions> = {}, think = 1000) =>
  new Game({ ...options, ...over }, bot, () => think, () => {}, (e) => { throw e })

/** Plays white's moves, letting the bot answer each one. */
async function play(game: Game, moves: string[]) {
  for (const uci of moves) {
    expect(game.playerMove(uci)).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
  }
}

describe('Game', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('takes time off the mover and adds the increment', async () => {
    const game = start(scripted(['e7e5']))
    await vi.advanceTimersByTimeAsync(5000)
    await play(game, ['e2e4'])
    expect(game.timeLeft('white')).toBe(57_000)
    expect(game.record.moves[1]).toMatchObject({ uci: 'e7e5', elapsedMs: 1000, clockMs: 61_000 })
  })

  it('does not give thinking time back when the app is closed', async () => {
    const game = start(scripted(['e7e5']))
    await play(game, ['e2e4'])
    await vi.advanceTimersByTimeAsync(30_000)
    const note = noteClock(undefined, 'a.pgn', game.record, game.timeLeft('white'))
    game.close()
    await vi.advanceTimersByTimeAsync(3_600_000) // time away does not count
    const again = new Game(options, scripted([]), () => 1000, () => {}, (e) => { throw e }, game.record, notedClock(note, 'a.pgn', game.record))
    expect(again.timeLeft('white')).toBe(32_000)
    again.playerMove('g1f3')
    expect(again.record.moves[2]).toMatchObject({ elapsedMs: 30_000, clockMs: 34_000 })
    expect(notedClock(note, 'a.pgn', again.record)).toBeUndefined() // another position now
    expect([undefined, 'x', '{}', 'null'].map((n) => notedClock(n, 'a.pgn', game.record))).toEqual([undefined, undefined, undefined, undefined])
    again.close()
  })

  it('keeps a clock for each unfinished game', () => {
    const { record } = start(scripted([]))
    let notes = noteClock(undefined, 'a.pgn', record, 4000)
    notes = noteClock(notes, 'b.pgn', record, 9000) // the same moves on another clock
    expect(['a.pgn', 'b.pgn', 'c.pgn'].map((f) => notedClock(notes, f, record))).toEqual([4000, 9000, undefined])
    notes = noteClock(notes, 'b.pgn', record) // over
    expect(['a.pgn', 'b.pgn'].map((f) => notedClock(notes, f, record))).toEqual([4000, undefined])
    for (let i = 0; i < 30; i++) notes = noteClock(notes, `${i}.pgn`, record, i)
    expect(Object.keys(JSON.parse(notes))).toHaveLength(20)
  })

  it('gives no time back when the clock of the computer is set back', async () => {
    const game = start(scripted([]))
    await vi.advanceTimersByTimeAsync(10_000)
    vi.setSystemTime(Date.now() - 30_000)
    await vi.advanceTimersByTimeAsync(100)
    expect(game.timeLeft('white')).toBeLessThanOrEqual(50_000)
    game.close()
  })

  it('loses on time', async () => {
    const game = start(scripted([]))
    await vi.advanceTimersByTimeAsync(60_100)
    expect([game.record.result, game.reason]).toEqual(['0-1', 'time'])
    expect(game.playerMove('e2e4')).toBe(false)
  })

  it('keeps the used time when the player resigns', async () => {
    const game = start(scripted([]))
    await vi.advanceTimersByTimeAsync(5000)
    game.resign()
    expect(game.timeLeft('white')).toBe(55_000)
  })

  it('draws by threefold repetition', async () => {
    const game = start(scripted(['g8f6', 'f6g8', 'g8f6', 'f6g8']))
    await play(game, ['g1f3', 'f3g1', 'g1f3', 'f3g1'])
    expect([game.record.result, game.reason]).toEqual(['1/2-1/2', 'threefold repetition'])
  })

  it('ends on checkmate', async () => {
    const game = start(scripted(['e7e5', 'd8h4']))
    await play(game, ['f2f3', 'g2g4'])
    expect([game.record.result, game.reason]).toEqual(['0-1', 'checkmate'])
    expect(game.record.moves[3].san).toBe('Qh4#')
  })

  it('records castling as e1g1', async () => {
    const game = start(scripted(['a7a6', 'b7b6', 'c7c6', 'd7d6']))
    await play(game, ['e2e4', 'g1f3', 'f1c4', 'e1g1'])
    expect(game.record.moves[6]).toMatchObject({ uci: 'e1g1', san: 'O-O' })
  })

  it('ignores a bot answer that arrives after the game is closed or resigned', async () => {
    for (const stop of ['close', 'resign'] as const) {
      let answer!: (move: BotMove) => void
      const bot: Bot = { load: async () => {}, move: () => new Promise((r) => (answer = r)) }
      const game = start(bot, { playerColor: 'black' })
      game[stop]()
      answer(reply('e2e4'))
      await vi.advanceTimersByTimeAsync(5000)
      expect(game.record.moves).toHaveLength(0)
    }
  })

  it('stops without a result when the bot fails', async () => {
    const errors: unknown[] = []
    const bot: Bot = { load: async () => {}, move: async () => Promise.reject(new Error('boom')) }
    const game = new Game({ ...options, playerColor: 'black' }, bot, () => 0, () => {}, (e) => errors.push(e))
    await vi.advanceTimersByTimeAsync(120_000)
    game.resign()
    expect([errors.length, game.record.result]).toEqual([1, '*'])
  })

  it('rejects illegal moves', () => {
    const game = start(scripted([]))
    expect(game.playerMove('e2e5')).toBe(false)
    expect(game.playerMove('nonsense')).toBe(false)
    game.close()
  })
})
