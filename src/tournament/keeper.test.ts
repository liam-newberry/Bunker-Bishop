import { describe, expect, it } from 'vitest'
import type { GameRecord } from '../types'
import { createKeeper } from './keeper'
import { isSaved, YOU, yourMatch, type Saved } from './tournament'

const clock = { baseMs: 300_000, incrementMs: 0 }
const named = (name: string) => (name === YOU ? YOU : `Bot ${name} (600)`)
/** Your game of this round, which you win, or leave open. */
const game = (saved: Saved, how: 'won' | 'lost' | 'open' = 'open'): GameRecord => {
  const { white, black } = yourMatch(saved.event!)!
  const wins = (white === YOU) === (how === 'won') ? '1-0' : '0-1'
  return { moves: [], timeControl: clock, white: named(white), black: named(black), result: how === 'open' ? '*' : wins, date: '2026.12.25' }
}

/** A disk that outlives the app: `open` is a new launch. */
function setup() {
  const disk: { saved?: Saved } = {}
  const games: Record<string, GameRecord> = {}
  const open = async () => {
    const keeper = createKeeper({
      read: async () => structuredClone(disk.saved), write: async (s) => void (disk.saved = structuredClone(s)),
      fileOf: (g) => Object.keys(games).find((k) => games[k] === g), find: async (f) => games[f] && { game: games[f] }, problem: (e) => { throw e },
    })
    return { keeper, waiting: await keeper.refresh() }
  }
  return { disk, games, open }
}
const start = async () => {
  const all = setup()
  const { keeper } = await all.open()
  keeper.begin('League', 1200, clock, '2026.12.25')
  return { ...all, keeper }
}
const done = (saved: Saved) => saved.event!.rounds.flat().filter((m) => m.score !== undefined && [m.white, m.black].includes(YOU)).length

describe('keeping a tournament', () => {
  it('counts your game once, and no other', async () => {
    const { keeper, disk } = await start()
    const mine = game(keeper.saved!)
    keeper.started(mine)
    expect(keeper.finished(game(keeper.saved!, 'won'))).toBe(false)
    mine.result = '1-0'
    expect(keeper.finished(mine)).toBe(true)
    expect(keeper.finished(mine)).toBe(false)
    expect(done(disk.saved!)).toBe(1)
  })
  it('finds a game you left, and one that ended as the app closed', async () => {
    const { keeper, games, open, disk } = await start()
    const mine = (games['a.pgn'] = game(keeper.saved!))
    keeper.started(mine)
    keeper.kept(mine)
    const again = await open()
    expect(again.waiting).toBe(mine)
    expect(again.keeper.ours(mine)).toBe(true)
    mine.result = '0-1'
    expect((await open()).waiting).toBeUndefined()
    expect(done(disk.saved!)).toBe(1)
  })
  it('plays a deleted game again', async () => {
    const { keeper, games, open } = await start()
    const mine = (games['a.pgn'] = game(keeper.saved!))
    keeper.started(mine)
    keeper.kept(mine)
    delete games['a.pgn']
    const { keeper: again, waiting } = await open()
    expect(waiting).toBeUndefined()
    expect(yourMatch(again.saved!.event!)).toBeDefined()
    expect(again.saved!.event!.file).toBeUndefined()
  })
  it('does not count a game from a tournament you left', async () => {
    const { keeper, disk } = await start()
    const mine = game(keeper.saved!)
    keeper.started(mine)
    keeper.quit()
    keeper.begin('Cup', 1200, clock, '2026.12.25')
    mine.result = '1-0'
    expect(keeper.finished(mine)).toBe(false)
    expect(done(disk.saved!)).toBe(0)
  })
  it('refuses an old copy of a game that is already counted', async () => {
    const { keeper, disk } = await start()
    const mine = game(keeper.saved!, 'lost')
    const stale: GameRecord = { ...mine, result: '*' }
    keeper.started(mine)
    keeper.finished(mine)
    keeper.started(stale)
    stale.result = mine.result
    expect(keeper.finished(stale)).toBe(false)
    expect(done(disk.saved!)).toBe(1)
  })
  it('keeps the game when it cannot be read just now', async () => {
    const { keeper, disk, games, open } = await start()
    const mine = (games['a.pgn'] = game(keeper.saved!))
    keeper.started(mine)
    keeper.kept(mine)
    Object.defineProperty(games, 'a.pgn', { get: () => { throw new Error('busy') }, configurable: true })
    await expect(open()).rejects.toThrow('busy')
    expect(disk.saved!.event!.file).toBe('a.pgn')
  })
  it('knows a usable file from a damaged one', async () => {
    const { disk } = await start()
    const { event } = disk.saved!
    expect(isSaved(disk.saved)).toBe(true)
    expect(isSaved({ past: [] })).toBe(true)
    for (const bad of [{ ...event, rounds: [] }, { ...event, elos: {} }, { ...event, kind: 'x' }, { ...event, rounds: [[{ white: YOU }]] }]) expect(isSaved({ past: [], event: bad })).toBe(false)
    expect(isSaved({ past: [{}] })).toBe(false)
  })
  it('is not replaced by a second click on Start', async () => {
    const { keeper } = await start()
    const { event } = keeper.saved!
    keeper.begin('Cup', 1200, clock, '2026.12.25')
    expect(keeper.saved!.event).toBe(event)
  })
  it('refuses a round that is open with no game for you in it', () => {
    const elos = { [YOU]: 1200, Pip: 600, Vex: 700 }
    const rounds = [[{ white: YOU, black: 'Pip', score: 1 }, { white: 'Pip', black: 'Vex' }]]
    expect(isSaved({ past: [], event: { kind: 'Cup', date: '', control: clock, elos, rounds } })).toBe(false)
  })
  it('remembers how it ended', async () => {
    const { keeper, disk } = await start()
    while (yourMatch(keeper.saved!.event!)) {
      const mine = game(keeper.saved!, 'won')
      keeper.started(mine)
      keeper.finished(mine)
    }
    expect(disk.saved!.past).toEqual([expect.objectContaining({ kind: 'League', place: 1 })])
    keeper.quit()
    expect(disk.saved).toEqual({ past: disk.saved!.past })
  })
})
