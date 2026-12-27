import { beforeEach, expect, it, vi } from 'vitest'

const disk = new Map<string, string>()
let full = false
vi.mock('@tauri-apps/plugin-fs', () => ({
  BaseDirectory: { AppData: 0 },
  mkdir: async () => {},
  exists: async (path: string) => disk.has(path),
  readTextFile: async (path: string) => (await new Promise((go) => setTimeout(go, 5)), disk.get(path)!),
  writeTextFile: async (path: string, text: string) => {
    if (full) throw new Error('full')
    disk.set(path, text)
  },
  rename: async (from: string, to: string) => (disk.set(to, disk.get(from)!), disk.delete(from)),
}))
const { keepAnswer, readProgress } = await import('./store')
const { finishUp } = await import('../closing')
beforeEach(() => ((full = false), disk.clear()))

it('keeps answers that could not be saved for the next time', async () => {
  full = true
  await expect(keepAnswer('a', true, 1, [])).rejects.toThrow('full')
  await expect(keepAnswer('b', false, 1, [])).rejects.toThrow('full')
  expect(await finishUp()).toBe(false)
  full = false
  expect(await finishUp()).toBe(true)
  expect(await finishUp()).toBe(true) // each counts once
  expect(await readProgress()).toEqual({ a: { level: 1, due: 2, seen: [] }, b: { level: 0, due: 2, seen: [] } })
})
