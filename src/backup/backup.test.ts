import { beforeEach, expect, it, vi } from 'vitest'

const disk = new Map<string, string>()
let failing: string | undefined // writing this file fails
vi.mock('@tauri-apps/plugin-fs', () => ({
  BaseDirectory: { AppData: 0 },
  mkdir: async () => {},
  exists: async (path: string) => path === '' || disk.has(path) || [...disk.keys()].some((k) => k.startsWith(`${path}/`)),
  readTextFile: async (path: string) => disk.get(path)!,
  writeTextFile: async (path: string, text: string) => {
    if (path === `${failing}.tmp`) throw new Error('full')
    disk.set(path, text)
  },
  readDir: async (dir: string) =>
    [...disk.keys()].flatMap((k) => (dir ? (k.startsWith(`${dir}/`) ? [k.slice(dir.length + 1)] : []) : k.includes('/') ? [] : [k])).map((name) => ({ name, isFile: true })),
  remove: async (path: string) => void disk.delete(path),
  rename: async (from: string, to: string) => (disk.set(to, disk.get(from)!), disk.delete(from)),
}))
const { carryOut, collect, gamesIn, parse, prepare, previous, waiting } = await import('./backup')

beforeEach(() => {
  disk.clear()
  failing = undefined
  // Its entries can be spread, as those of the real one.
  const store = {}
  Object.defineProperties(store, {
    clear: { value: () => Object.keys(store).forEach((key) => delete (store as any)[key]) },
    setItem: { value: (key: string, value: string) => void ((store as any)[key] = value) },
  })
  vi.stubGlobal('localStorage', store)
})
const fill = (files: Record<string, string>) => Object.entries(files).forEach(([path, text]) => disk.set(path, text))
const old = { 'games/a.pgn': '1. e4 *', 'games/b.pgn': '1. d4 1-0', 'reviews/1.json': '{}', 'improve/games.json': '{}', 'online/lichess.bo.2026-12.json': '[]', 'rated.json': '{"rating":1200}' }

it('puts everything back as it was, and can undo that', async () => {
  fill({ ...old, 'games/a.pgn.tmp': 'half', 'rated.json.damaged': 'x', 'notes.txt': 'not ours' })
  localStorage.setItem('volume', '0.5')
  const backup = parse(JSON.stringify(await collect()))
  expect(backup.files).toEqual(old)
  expect(gamesIn(backup)).toBe(2)

  disk.set('games/a.pgn', '1. e4 e5 *')
  disk.set('games/c.pgn', '1. c4 *')
  disk.set('cup.json', '{}')
  localStorage.setItem('volume', '1')
  localStorage.setItem('style', 'Wild')
  const later = (await collect()).files
  await prepare(backup)
  expect(await waiting()).toBe(true)
  expect(disk.get('games/a.pgn')).toBe('1. e4 e5 *') // nothing changes until the app starts again
  await carryOut()
  expect(await waiting()).toBe(false)
  expect((await collect()).files).toEqual(old)
  expect({ ...localStorage }).toEqual({ volume: '0.5' })
  expect(disk.get('notes.txt')).toBe('not ours')

  await prepare((await previous())!)
  await carryOut()
  expect((await collect()).files).toEqual(later)
  expect({ ...localStorage }).toEqual({ volume: '1', style: 'Wild' })
})

it('starts over after stopping halfway', async () => {
  fill(old)
  const backup = await collect()
  disk.set('games/z.pgn', '1. a3 *')
  await prepare(backup)
  failing = 'rated.json'
  await expect(carryOut()).rejects.toThrow('full')
  expect(await waiting()).toBe(true)
  failing = undefined
  await carryOut()
  expect((await collect()).files).toEqual(old)
})

it('changes nothing if the copy of now cannot be kept', async () => {
  fill(old)
  failing = 'before-restore.json'
  await expect(prepare(await collect())).rejects.toThrow('full')
  expect(await waiting()).toBe(false)
})

it('refuses anything that is not a backup', () => {
  const good = { app: 'Bunker Bishop', version: 1, made: '2026-12-25', files: {}, settings: {} }
  expect(parse(JSON.stringify(good))).toEqual(good)
  for (const bad of ['', '[]', 'null', '1. e4 *', JSON.stringify({ ...good, files: { 'games/a.pgn': 5 } }), JSON.stringify({ ...good, settings: null })])
    expect(() => parse(bad)).toThrow('not a Bunker Bishop backup')
  expect(() => parse(JSON.stringify({ ...good, version: 2 }))).toThrow('newer version')
  for (const path of ['../x.json', 'games/../../x.pgn', '/etc/x.json', 'games/.hid.pgn', 'other/a.json', 'restore.json', 'a.txt', 'games/a/b.pgn'])
    expect(() => parse(JSON.stringify({ ...good, files: { [path]: '' } }))).toThrow('not from Bunker Bishop')
})
