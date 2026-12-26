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
const { did, weekPlan } = await import('./store')
const { finishUp } = await import('../closing')
const { DRILLS } = await import('../endgames/drills')
const { LESSONS } = await import('../lessons/lessons')
const { mondayOf } = await import('./plan')
const { today } = await import('../practice/puzzles')
beforeEach(() => ((full = false), disk.clear()))

it('says whether a change that has only just begun was saved', async () => {
  const lesson = LESSONS[0].id
  await weekPlan(() => ({ week: mondayOf(today()), theme: 'fork', count: 1, games: 5, lesson, puzzles: 'fork', drill: DRILLS[0].id, solved: [] }))
  full = true
  did({ lesson }).catch(() => {})
  expect(await finishUp()).toBe(false)
  full = false
  expect(await finishUp()).toBe(true)
  expect(JSON.parse(disk.get('plan.json')!).lessonDone).toBe(true)
})
