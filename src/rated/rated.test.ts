import { describe, expect, it } from 'vitest'
import type { GameRecord } from '../types'
import { createRated } from './rated'
import { isLedger } from './store'
import { CLOCKS, ratingOf, type Ledger } from './rating'

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const game = (result: GameRecord['result'], white = 'You', minutes = 5): GameRecord => ({
  moves: [{ uci: 'e2e4', san: 'e4', fenBefore: START_FEN, clockMs: 0, elapsedMs: 0 }],
  timeControl: { baseMs: minutes * 60_000, incrementMs: 0 }, white, black: white === 'You' ? 'Bot (1200)' : 'You', result, date: '2026.12.21',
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
    const rated = await open()
    rated.moved(game('*'), 'QuietRook', 1200)
    expect(rated.deleted('b.pgn')).toBeUndefined()
    rated.deleted('a.pgn')
    delete saved['a.pgn']
    expect(ratingOf((await open()).ledger!, 'Blitz')).toBe(1168)
    const last = await open()
    last.forfeit()
    expect(last.ledger!.games).toHaveLength(1)
  })
  it('does not take a game that never reached the disk as a loss', async () => {
    const { open } = setup()
    ;(await open()).moved(game('*'), 'QuietRook', 1200)
    expect((await open()).ledger).toEqual({ rating: 1200, games: [] })
  })
  it('waits when the game cannot be read just now', async () => {
    const { disk, open, saved } = setup({ 'a.pgn': game('*') })
    ;(await open()).moved(game('*'), 'QuietRook', 1200)
    Object.defineProperty(saved, 'a.pgn', { get: () => { throw new Error('busy') }, configurable: true })
    await expect(open()).rejects.toThrow('busy')
    expect(disk.ledger!.pending).toBeDefined()
    Object.defineProperty(saved, 'a.pgn', { value: game('1-0') })
    expect(ratingOf((await open()).ledger!, 'Blitz')).toBe(1232)
  })
  it('settles a game that ended just as the app closed', async () => {
    const { open, saved } = setup({ 'a.pgn': game('*') })
    ;(await open()).moved(game('*'), 'QuietRook', 1200)
    saved['a.pgn'] = game('1-0')
    expect(ratingOf((await open()).ledger!, 'Blitz')).toBe(1232)
  })
  it('counts a deletion the app did not live to finish, and undoes one that failed', async () => {
    const { disk, open, saved } = setup({ 'a.pgn': game('*') })
    const rated = await open()
    rated.moved(game('*'), 'QuietRook', 1200)
    await rated.deleting('a.pgn')
    expect((await open()).ledger!.pending!.deleted).toBeUndefined() // the file is still there
    await (await open()).deleting('a.pgn')
    delete saved['a.pgn']
    expect(ratingOf((await open()).ledger!, 'Blitz')).toBe(1168)
    expect(disk.ledger!.games).toHaveLength(1)
  })
  it('is unsure about a game it could not look at', async () => {
    const { open, saved } = setup({ 'a.pgn': game('*') })
    const first = await open()
    first.moved(game('*'), 'QuietRook', 1200)
    expect(first.unsure).toBe(false)
    const again = await open()
    expect(again.unsure).toBe(false)
    Object.defineProperty(saved, 'a.pgn', { get: () => { throw new Error('busy') }, configurable: true })
    await expect(again.refresh()).rejects.toThrow('busy')
    expect(again.unsure).toBe(false) // seen unfinished by this very launch
  })
  it('remembers a rated game before your first move, at no cost', async () => {
    const asBlack = game('*', 'Bot (1200)')
    const { open } = setup({ 'a.pgn': asBlack })
    ;(await open()).moved(asBlack, 'QuietRook', 1200)
    const again = await open()
    expect(again.pendingFor(asBlack)).toMatchObject({ opponent: 'QuietRook', idle: true })
    again.moved({ ...asBlack, moves: [...asBlack.moves, { ...asBlack.moves[0], fenBefore: START_FEN.replace(' w ', ' b ') }] }, 'QuietRook', 1200)
    expect(again.pendingFor(asBlack)!.idle).toBeUndefined()
    expect(again.forfeit()).toMatchObject({ change: -32 })
    again.moved(asBlack, 'QuietRook', 1200)
    expect(again.forfeit()).toBeUndefined()
    expect(again.ledger!.games).toHaveLength(1)
  })
  it('knows a usable file from a damaged one', () => {
    const entry = { date: '', botElo: 1380, opponent: 'QuietRook', score: 1, change: 30, rating: 1400 }
    expect(isLedger({ rating: 1200, games: [entry], pending: { file: 'a', opponent: 'b', botElo: 1 } })).toBe(true)
    for (const bad of [null, { rating: 1200 }, { rating: 1200, games: [null] }, { rating: 1200, games: [{ ...entry, rating: null }] }, { rating: 1200, games: [], pending: {} }]) expect(isLedger(bad)).toBe(false)
  })
  it('changes nothing when the bot breaks', async () => {
    const { open } = setup({ 'a.pgn': game('*') })
    const rated = await open()
    rated.moved(game('*'), 'QuietRook', 1200)
    rated.cancel()
    expect(rated.ledger).toEqual({ rating: 1200, games: [] })
  })
  it('keeps an Elo for each clock', async () => {
    const { open } = setup()
    const rated = await open()
    const play = (minutes: number) => (rated.moved(game('*', 'You', minutes), 'QuietRook', 1200), rated.finished(game('1-0', 'You', minutes)))
    expect(play(5)).toMatchObject({ clock: 'Blitz', rating: 1232 })
    expect(play(1)).toMatchObject({ clock: 'Bullet', rating: 1232 }) // its first game too, from the same start
    expect(play(5)).toMatchObject({ clock: 'Blitz', rating: 1261 })
    expect(CLOCKS.map((c) => ratingOf(rated.ledger!, c))).toEqual([1232, 1261, 1200])
    expect(play(30)).toMatchObject({ clock: 'Rapid', rating: 1232 })
  })
  it('starts every clock from an Elo saved before they were split', async () => {
    const { disk, open } = setup()
    disk.ledger = { rating: 1400, games: [{ date: '', botElo: 1380, opponent: 'QuietRook', score: 1, change: 30, rating: 1400 }] }
    const { ledger } = await open()
    expect(CLOCKS.map((c) => ratingOf(ledger!, c))).toEqual([1400, 1400, 1400])
  })
})
