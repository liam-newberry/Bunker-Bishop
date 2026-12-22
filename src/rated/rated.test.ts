import { describe, expect, it } from 'vitest'
import type { GameRecord } from '../types'
import { createRated } from './rated'
import type { Ledger } from './rating'

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const game = (result: GameRecord['result'], white = 'You'): GameRecord => ({
  moves: [{ uci: 'e2e4', san: 'e4', fenBefore: START_FEN, clockMs: 0, elapsedMs: 0 }],
  timeControl: { baseMs: 300_000, incrementMs: 0 }, white, black: white === 'You' ? 'Bot (1200)' : 'You', result, date: '2026.12.21',
})

/** A disk that outlives the app: `open` is a new launch. */
function setup(saved: Record<string, GameRecord> = {}, estimate?: number) {
  const disk: { ledger?: Ledger } = {}
  const open = async () => {
    const rated = createRated({
      read: async () => structuredClone(disk.ledger),
      write: async (l) => void (disk.ledger = structuredClone(l)),
      fileOf: () => 'a.pgn', find: async (file) => saved[file] && { game: saved[file] }, estimate: async () => estimate,
      problem: (e) => { throw e },
    })
    await rated.refresh()
    return rated
  }
  return { disk, open, saved }
}

describe('keeping your Elo', () => {
  it('starts at 1200, or at your estimate from casual games', async () => {
    expect((await setup().open()).ledger!.rating).toBe(1200)
    expect((await setup({}, 1534).open()).ledger!.rating).toBe(1534)
  })
  it('counts a finished game once', async () => {
    const { open } = setup()
    const rated = await open()
    rated.moved(game('*'), 'QuietRook', 1200)
    expect(rated.finished(game('1-0'))).toMatchObject({ change: 32, rating: 1232 })
    expect(rated.finished(game('1-0'))).toBeUndefined()
  })
  it('does not count a game you never moved in', async () => {
    const { open } = setup()
    const rated = await open()
    rated.moved(game('*', 'Bot (1200)'), 'QuietRook', 1200) // only White, the bot, has moved
    expect(rated.finished(game('1-0', 'Bot (1200)'))).toBeUndefined()
    expect(rated.ledger).toEqual({ rating: 1200, games: [] })
  })
  it('keeps an unfinished game for the next launch', async () => {
    const { open } = setup({ 'a.pgn': game('*') })
    ;(await open()).moved(game('*'), 'QuietRook', 1200)
    const again = await open()
    expect(again.pendingFor(game('*'))?.opponent).toBe('QuietRook')
    expect(again.ledger!.games).toHaveLength(0)
  })
  it('takes a deleted or abandoned game as one loss', async () => {
    const { open, saved } = setup({ 'a.pgn': game('*') })
    ;(await open()).moved(game('*'), 'QuietRook', 1200)
    delete saved['a.pgn']
    expect((await open()).ledger).toMatchObject({ rating: 1168 })
    const last = await open()
    last.forfeit()
    expect(last.ledger!.games).toHaveLength(1)
  })
  it('settles a game that ended just as the app closed', async () => {
    const { open, saved } = setup({ 'a.pgn': game('*') })
    ;(await open()).moved(game('*'), 'QuietRook', 1200)
    saved['a.pgn'] = game('1-0')
    expect((await open()).ledger!.rating).toBe(1232)
  })
  it('changes nothing when the bot breaks', async () => {
    const { open } = setup({ 'a.pgn': game('*') })
    const rated = await open()
    rated.moved(game('*'), 'QuietRook', 1200)
    rated.cancel()
    expect(rated.ledger).toEqual({ rating: 1200, games: [] })
  })
})
