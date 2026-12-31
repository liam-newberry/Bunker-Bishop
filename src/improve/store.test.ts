import { beforeEach, expect, it, vi } from 'vitest'
import type { Studied } from './lessons'

const disk = new Map<string, string>()
vi.mock('@tauri-apps/plugin-fs', () => ({
  BaseDirectory: { AppData: 0 },
  mkdir: async () => {},
  exists: async (path: string) => disk.has(path),
  readTextFile: async (path: string) => disk.get(path)!,
  writeTextFile: async (path: string, text: string) => void disk.set(path, text),
  rename: async (from: string, to: string) => (disk.set(to, disk.get(from)!), disk.delete(from)),
}))
const { readBook, update } = await import('./store')
beforeEach(() => disk.clear())
const studied = (against: string) => ({ against }) as Studied

it('keeps both when two games are written at once', async () => {
  await Promise.all([update('a', async () => studied('Ann')), update('b', async () => studied('Bo'))])
  expect(Object.keys(await readBook())).toEqual(['a', 'b'])
})
it('leaves a game alone that was never studied', async () => {
  await update('a', async (old) => old && studied('Bo'))
  expect(await readBook()).toEqual({})
  await update('a', async () => studied('Ann'))
  await update('a', async (old) => old && studied('Bo'))
  expect((await readBook()).a.against).toBe('Bo')
})
it('keeps what was found under the old grading, to be studied again', async () => {
  disk.set('improve/games.json', JSON.stringify({ version: 2, games: { a: studied('Ann'), b: studied('Bo') } }))
  expect(await readBook()).toEqual({ a: { against: 'Ann', old: true }, b: { against: 'Bo', old: true } })
  await update('a', async () => studied('Ann'))
  expect(await readBook()).toEqual({ a: { against: 'Ann' }, b: { against: 'Bo', old: true } })
  disk.set('improve/games.json', JSON.stringify({ version: 3, games: { a: studied('Ann') } }))
  expect(await readBook()).toEqual({ a: { against: 'Ann', old: true } })
  disk.set('improve/games.json', JSON.stringify({ version: 1, games: { a: studied('Ann') } }))
  expect(await readBook()).toEqual({})
})
