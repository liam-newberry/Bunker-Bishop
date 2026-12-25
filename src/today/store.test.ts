import { beforeEach, expect, it, vi } from 'vitest'

const disk = new Map<string, string>()
vi.mock('@tauri-apps/plugin-fs', () => ({
  BaseDirectory: { AppData: 0 },
  mkdir: async () => {},
  exists: async (path: string) => disk.has(path),
  readTextFile: async (path: string) => disk.get(path)!,
  writeTextFile: async (path: string, text: string) => void disk.set(path, text),
  rename: async (from: string, to: string) => (disk.set(to, disk.get(from)!), disk.delete(from)),
}))
beforeEach(() => (disk.clear(), vi.resetModules(), vi.useFakeTimers({ now: new Date(2026, 11, 25, 9) })))

it('takes old days from the games once, so a game over midnight is one day', async () => {
  const { backfill, readDays, trained } = await import('./store')
  const { dayOf } = await import('./today')
  const [day, old] = [dayOf('2026.12.25')!, dayOf('2026.12.01')!]
  backfill(async () => ['2026.12.01'])
  await trained() // a game begun on the 24th ends now
  expect([...(await readDays())].sort()).toEqual([old, day])
  const later = vi.fn(async () => ['2026.12.24'])
  backfill(later)
  expect(later).not.toHaveBeenCalled()
  expect(JSON.parse(disk.get('days.json')!)).toHaveLength(2)
})
it('remembers the day a game ended', async () => {
  const { endedOn, readEnds } = await import('./store')
  await endedOn('a.pgn', '2026.12.25')
  await endedOn('b.pgn', '2026.12.26')
  expect(await readEnds()).toEqual({ 'a.pgn': '2026.12.25', 'b.pgn': '2026.12.26' })
  expect(JSON.parse(disk.get('ended.json')!)).toEqual({ 'a.pgn': '2026.12.25', 'b.pgn': '2026.12.26' })
})
