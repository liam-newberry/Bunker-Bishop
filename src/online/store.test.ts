import { beforeEach, expect, it, vi } from 'vitest'
import type { OnlineGame } from './sites'
import { keepMonth, listAccounts, readGames, removeAccount } from './store'

const files = vi.hoisted(() => new Map<string, string>())
vi.mock('@tauri-apps/plugin-fs', () => ({
  BaseDirectory: { AppData: 1 },
  exists: async (path: string) => files.has(path) || [...files.keys()].some((k) => k.startsWith(`${path}/`)),
  mkdir: async () => {},
  readDir: async (dir: string) => [...files.keys()].filter((k) => k.startsWith(`${dir}/`)).map((k) => ({ name: k.slice(dir.length + 1) })),
  readTextFile: async (path: string) => files.get(path)!,
  writeTextFile: async (path: string, text: string) => void files.set(path, text),
  rename: async (from: string, to: string) => (files.set(to, files.get(from)!), files.delete(from)),
  remove: async (path: string) => void files.delete(path),
}))
beforeEach(() => files.clear())

const game = (id: string, at: number) => ({ id, at }) as OnlineGame
const ann = { site: 'lichess', user: 'Ann' } as const
const other = { site: 'lichess', user: 'ann-2' } as const

it('keeps months apart, replaces a month, and survives a damaged file', async () => {
  expect(await listAccounts()).toEqual([])
  await keepMonth(ann, '2026-11', [game('a', 1)])
  await keepMonth({ ...ann, user: 'ann', latest: '2026-12' }, '2026-12', [game('b', 2)])
  await keepMonth(ann, '2026-12', [game('c', 3), game('b', 2)])
  expect((await readGames(ann)).map((g) => g.id)).toEqual(['c', 'b', 'a'])
  expect((await listAccounts()).length).toBe(1)
  files.set('online/lichess.ann.2026-12.json', '[{')
  expect((await readGames(ann)).map((g) => g.id)).toEqual(['a'])
})

it('removes one account and only its games', async () => {
  await keepMonth(ann, '2026-12', [game('a', 1)])
  await keepMonth(other, '2026-12', [game('z', 1)])
  await removeAccount(ann)
  expect(await listAccounts()).toEqual([other])
  expect([...files.keys()].sort()).toEqual(['online/accounts.json', 'online/lichess.ann-2.2026-12.json'])
})
