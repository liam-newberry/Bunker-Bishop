import { describe, expect, it } from 'vitest'
import type { GameRecord } from '../types'
import { createKeeper } from './keeper'
import { YOU, yourMatch, type Saved } from './tournament'

const clock = { baseMs: 300_000, incrementMs: 0 }
const game = (result: GameRecord['result'] = '*'): GameRecord => ({ moves: [], timeControl: clock, white: YOU, black: 'Bot Pip (600)', result, date: '2026.12.25' })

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
    const mine = game()
    keeper.started(mine)
    expect(keeper.finished(game('1-0'))).toBe(false)
    mine.result = '1-0'
    expect(keeper.finished(mine)).toBe(true)
    expect(keeper.finished(mine)).toBe(false)
    expect(done(disk.saved!)).toBe(1)
  })
  it('finds a game you left, and one that ended as the app closed', async () => {
    const { keeper, games, open, disk } = await start()
    const mine = (games['a.pgn'] = game())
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
    const mine = (games['a.pgn'] = game())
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
    const mine = game()
    keeper.started(mine)
    keeper.quit()
    keeper.begin('Cup', 1200, clock, '2026.12.25')
    mine.result = '1-0'
    expect(keeper.finished(mine)).toBe(false)
    expect(done(disk.saved!)).toBe(0)
  })
  it('remembers how it ended', async () => {
    const { keeper, disk } = await start()
    while (yourMatch(keeper.saved!.event!)) {
      const mine = game('1-0')
      keeper.started(mine)
      keeper.finished(mine)
    }
    expect(disk.saved!.past).toEqual([expect.objectContaining({ kind: 'League', place: 1 })])
    keeper.quit()
    expect(disk.saved).toEqual({ past: disk.saved!.past })
  })
})
