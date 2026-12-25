import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fromPgn } from './pgn/pgn'

const disk = new Map<string, string>()
const locked = new Set<string>() // files that can't be read just now
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn(), save: vi.fn() }))
vi.mock('@tauri-apps/plugin-fs', () => ({
  BaseDirectory: { AppData: 0 },
  mkdir: async () => {},
  exists: async (path: string) => disk.has(path),
  readTextFile: async (path: string) => {
    if (locked.has(path)) throw new Error('locked')
    return disk.get(path)!
  },
  writeTextFile: async (path: string, text: string) => void disk.set(path, text),
  readDir: async () => [],
  stat: async () => ({ size: 0 }),
  remove: async (path: string) => void disk.delete(path),
  rename: async (from: string, to: string) => {
    disk.set(to, disk.get(from)!)
    disk.delete(from)
  },
}))

const { deleteGame, keepReview, marked, readGame, saveGame, savedReview, setMark, setSummary, summaries } = await import('./library')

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
    expect(await summaries()).toEqual({ 'a.pgn': { accuracy: 90 } })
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
    const move = (cpWhite: number) => [{ cpWhite, bestUci: 'e2e4', winDrop: 0, accuracy: 100, cls: 'book' as const }]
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
