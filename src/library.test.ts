import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fromPgn } from './pgn/pgn'

const disk = new Map<string, string>()
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn(), save: vi.fn() }))
vi.mock('@tauri-apps/plugin-fs', () => ({
  BaseDirectory: { AppData: 0 },
  mkdir: async () => {},
  exists: async (path: string) => disk.has(path),
  readTextFile: async (path: string) => disk.get(path)!,
  writeTextFile: async (path: string, text: string) => void disk.set(path, text),
  readDir: async () => [],
  stat: async () => ({ size: 0 }),
  rename: async (from: string, to: string) => {
    disk.set(to, disk.get(from)!)
    disk.delete(from)
  },
}))

const { favorites, saveGame, setFavorite } = await import('./library')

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
    await Promise.all([setFavorite('a.pgn', true), setFavorite('b.pgn', true)])
    await setFavorite('a.pgn', false)
    expect([...(await favorites())]).toEqual(['b.pgn'])
  })
})
