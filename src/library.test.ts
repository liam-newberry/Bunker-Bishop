import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fromPgn, toPgn } from './pgn/pgn'
import { earnedAccuracy, GRADING } from './saved'

const disk = new Map<string, string>()
let full = false // nothing can be written
const locked = new Set<string>() // files that can't be read just now
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn(), save: vi.fn() }))
vi.mock('@tauri-apps/plugin-fs', () => ({
  BaseDirectory: { AppData: 0 },
  mkdir: async () => {},
  exists: async (path: string) => disk.has(path) || [...disk.keys()].some((k) => k.startsWith(`${path}/`)),
  readTextFile: async (path: string) => {
    if (locked.has(path)) throw new Error('locked')
    return disk.get(path)!
  },
  writeTextFile: async (path: string, text: string) => {
    if (full) throw new Error('full')
    disk.set(path, text)
  },
  readDir: async (dir: string) => [...disk.keys()].filter((k) => k.startsWith(`${dir}/`)).map((k) => ({ name: k.slice(dir.length + 1) })),
  stat: async () => ({ size: 0 }),
  remove: async (path: string) => void disk.delete(path),
  rename: async (from: string, to: string) => {
    disk.set(to, disk.get(from)!)
    disk.delete(from)
  },
}))

const { deleteGame, flush, keepReview, listGames, marked, newestGame, readGame, renewSummaries, saveGame, savedReview, setMark, setSummary, summaries } = await import('./library')

describe('library', () => {
  beforeEach(() => disk.clear())

  it('keeps one file per game, holding the newest moves', async () => {
    const game = fromPgn('1. e4 *')
    const first = saveGame(game)
    game.moves.push(...fromPgn('1. e4 e5 *').moves.slice(1))
    await Promise.all([first, saveGame(game)])
    expect(disk.size).toBe(1)
    expect(fromPgn([...disk.values()][0]).moves).toHaveLength(2)
  })

  it('brings old accuracy up to date once, and takes nothing away that was earned', async () => {
    const game = fromPgn('[White "You"]\n[Black "Bot Rosie (1000)"]\n[Result "1-0"]\n\n1. e4 e5 2. Ke2 a6 1-0')
    const at = (cls: string, winDrop: number) => ({ cls, winDrop, accuracy: 50, cpWhite: 0, bestUci: 'e2e4' }) as never
    disk.set('games/a.pgn', toPgn(game))
    disk.set('games/b.pgn', '1. d4 *') // never reviewed
    disk.set('summaries.json', JSON.stringify({ 'a.pgn': { accuracy: 99.5, scale: 2 }, 'b.pgn': { accuracy: 70, scale: 2 }, 'gone.pgn': { accuracy: 60, scale: 2 } }))
    await keepReview(game, [at('best', 0), at('best', 0), at('blunder', 40), at('best', 0)], 12)
    await renewSummaries(await listGames())
    const all = await summaries()
    expect(all['a.pgn'].accuracy).toBeLessThan(90)
    expect(all['a.pgn']).toMatchObject({ scale: 3, best: 99.5 })
    expect(earnedAccuracy(all['a.pgn'])).toBe(99.5)
    expect(all['a.pgn'].grades).toEqual({ Tactics: 'mistake' })
    expect(all['b.pgn']).toEqual({ accuracy: 70, scale: 3, graded: GRADING })
    expect(all['gone.pgn']).toEqual({ accuracy: 60, scale: 2 })

    await setSummary('a.pgn', { accuracy: 40, scale: 3 }) // reviewed again
    expect((await summaries())['a.pgn']).toEqual({ accuracy: 40, scale: 3, best: 99.5 })
  })

  it('leaves a game whose review can not be read just now for the next time', async () => {
    const game = fromPgn('[White "You"]\n[Black "Bot (1000)"]\n[Result "1-0"]\n\n1. e4 e5 2. Ke2 a6 1-0')
    const at = (cls: string, winDrop: number) => ({ cls, winDrop, accuracy: 50, cpWhite: 0, bestUci: 'e2e4' }) as never
    disk.set('games/a.pgn', toPgn(game))
    disk.set('summaries.json', JSON.stringify({ 'a.pgn': { accuracy: 80, scale: 3 } }))
    await keepReview(game, [at('best', 0), at('best', 0), at('blunder', 40), at('best', 0)], 12)
    const file = [...disk.keys()].find((k) => k.startsWith('reviews/'))!
    locked.add(file)
    expect(await renewSummaries(await listGames())).toBeUndefined()
    expect((await summaries())['a.pgn']).toEqual({ accuracy: 80, scale: 3 })
    locked.delete(file)
    expect(await renewSummaries(await listGames())).toBe(true)
    expect((await summaries())['a.pgn'].grades).toEqual({ Tactics: 'mistake' })
    expect(await renewSummaries(await listGames())).toBeUndefined() // once
  })

  it('drops only what is damaged in the summaries, and works that out again', async () => {
    const good = { accuracy: 90, scale: 3, graded: GRADING, opening: 'Ruy Lopez' }
    disk.set('summaries.json', JSON.stringify({ good, text: { ...good, accuracy: '99.4' }, none: null, word: 'x' }))
    expect(await summaries()).toEqual({ good, text: { scale: 3, opening: 'Ruy Lopez' } })
  })

  it('keeps no review of a game deleted meanwhile', async () => {
    const game = fromPgn('1. e4 e5 2. Ke2 *')
    disk.set('games/late.pgn', toPgn(game))
    await deleteGame('late.pgn', game)
    await keepReview(game, [], 12, 'late.pgn')
    expect([...disk.keys()].filter((k) => k.startsWith('reviews/'))).toEqual([])
  })

  it('keeps a new game back until what it is for is noted', async () => {
    const game = fromPgn('1. e4 *')
    const note = vi.fn(async () => {}).mockRejectedValueOnce(new Error('full')).mockRejectedValueOnce(new Error('full'))
    await expect(saveGame(game, note)).rejects.toThrow('full')
    await expect(saveGame(game, note)).rejects.toThrow('full') // also the next save
    expect(disk.size).toBe(0)
    await flush()
    expect(disk.size).toBe(1)
    await saveGame(game, note)
    expect(note).toHaveBeenCalledTimes(3)
  })

  it('tries a failed save again before anything is counted', async () => {
    const game = fromPgn('1. e4 *')
    await saveGame(game)
    game.result = '0-1'
    full = true
    await expect(saveGame(game)).rejects.toThrow('full')
    await expect(flush()).rejects.toThrow('full')
    expect((await newestGame())!.game!.result).toBe('*')
    full = false
    await flush()
    expect((await newestGame())!.game!.result).toBe('0-1')
    expect((await listGames())[0].game!.result).toBe('0-1')
  })

  it('says a game is gone before the tidying up', async () => {
    disk.set('games/gone.pgn', '1. e4 1-0')
    expect(await listGames()).toHaveLength(1)
    await setMark('favorites', 'gone.pgn', true)
    let marks = 0
    await deleteGame('gone.pgn', undefined, () => void (marks = JSON.parse(disk.get('favorites.json')!).length))
    expect(marks).toBe(1)
    expect(await listGames()).toEqual([])
  })

  it('notes what a new game is for before the game itself, once', async () => {
    const game = fromPgn('1. e4 *')
    const first = vi.fn(async () => expect(disk.size).toBe(0))
    await saveGame(game, first)
    expect(disk.size).toBe(1)
    await saveGame(game, first)
    expect(first).toHaveBeenCalledTimes(1)
  })
  it('shares one listing, but never an old one', async () => {
    const game = fromPgn('1. e4 *')
    await saveGame(game)
    const before = listGames()
    const both = await Promise.all([before, listGames()])
    expect(both[0]).toEqual(both[1])
    both[0].pop()
    expect(both[1]).toHaveLength(1)
    const slow = listGames()
    await new Promise((done) => setTimeout(done, 5)) // files are named by the time
    await saveGame(fromPgn('1. d4 *'))
    expect(await listGames()).toHaveLength(2)
    await slow
  })
  it('remembers favorites', async () => {
    await Promise.all([setMark('favorites', 'a.pgn', true), setMark('favorites', 'b.pgn', true)])
    await setMark('favorites', 'a.pgn', false)
    expect([...(await marked('favorites'))]).toEqual(['b.pgn'])
    expect((await marked('brilliant')).size).toBe(0)
  })

  it('never writes over a list it could not read', async () => {
    await setMark('favorites', 'a.pgn', true)
    await setSummary('a.pgn', { accuracy: 90 })
    for (const file of ['favorites.json', 'summaries.json']) locked.add(file)
    await expect(setMark('favorites', 'b.pgn', true)).rejects.toThrow('locked')
    await expect(setSummary('b.pgn', { accuracy: 80 })).rejects.toThrow('locked')
    locked.clear()
    expect([...(await marked('favorites'))]).toEqual(['a.pgn'])
    expect(await summaries()).toEqual({ 'a.pgn': { accuracy: 77.2, scale: 2 } })
  })

  it('brings old accuracy up to date, once', async () => {
    disk.set('summaries.json', JSON.stringify({ old: { accuracy: 100, opening: 'Ruy Lopez' }, none: {} }))
    await setSummary('new', { accuracy: 90, scale: 2 })
    await setSummary('newer', { accuracy: 80, scale: 2 })
    expect(await summaries()).toEqual({ old: { accuracy: 100, opening: 'Ruy Lopez', scale: 2 }, none: { scale: 2 }, new: { accuracy: 90, scale: 2 }, newer: { accuracy: 80, scale: 2 } })
  })

  it('sets a damaged list aside and says so', async () => {
    for (const [text, aside] of [['["a.pgn"', 'favorites.json.damaged'], ['{}', 'favorites.json.2.damaged']]) {
      disk.set('favorites.json', text)
      await expect(marked('favorites')).rejects.toThrow('damaged')
      expect(disk.get(aside)).toBe(text)
      expect((await marked('favorites')).size).toBe(0)
    }
    expect(disk.get('favorites.json.damaged')).toBe('["a.pgn"') // the first one is still there
  })

  it('deletes a game even when its marks cannot be read', async () => {
    disk.set('games/a.pgn', '1. e4 *')
    await setMark('favorites', 'a.pgn', true)
    locked.add('favorites.json')
    await deleteGame('a.pgn')
    locked.clear()
    expect(disk.has('games/a.pgn')).toBe(false)
  })

  it('tells a missing game from a damaged one and one that cannot be read now', async () => {
    disk.set('games/a.pgn', '1. e4 *')
    disk.set('games/b.pgn', '1. e4 Ke4 *')
    expect(await readGame('none.pgn')).toBeUndefined()
    expect((await readGame('a.pgn'))?.game?.moves).toHaveLength(1)
    expect(await readGame('b.pgn')).toEqual({})
    locked.add('games/a.pgn')
    await expect(readGame('a.pgn')).rejects.toThrow('locked')
    locked.clear()
  })

  it('keeps the deepest review, and drops it with the game', async () => {
    const game = fromPgn('1. e4 *')
    const move = (cpWhite: number) => [{ cpWhite, bestUci: 'e2e4', winDrop: 0, accuracy: 100, cls: 'book' as const, choices: 20 }]
    await keepReview(game, move(20), 14)
    expect(await savedReview(game, 16)).toBeUndefined()
    await keepReview(game, move(30), 18)
    await keepReview(game, move(40), 14) // a quick one that finishes late
    expect(await savedReview(game)).toEqual(move(30))
    expect(await savedReview(fromPgn('1. d4 *'))).toBeUndefined()
    await deleteGame('x.pgn', game)
    expect(await savedReview(game)).toBeUndefined()
  })
})
