import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { afterGames } from './afterGames'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

type Data = { result: number; link?: boolean }
function setup() {
  const disk: { game: boolean; full: boolean; data?: Data } = { game: false, full: false }
  const files = afterGames<Data>(
    async () => {
      if (disk.full) throw new Error('full')
      disk.game = true
    },
    async (data) => void (disk.data = data),
    (data) => !!data.link,
  )
  return { disk, files }
}

it('writes a result only once the game is saved, and tries again by itself', async () => {
  const { disk, files } = setup()
  disk.full = true
  await expect(files.write({ result: 1 })).rejects.toThrow('full')
  expect(disk.data).toBeUndefined()
  // The next game's link holds the unsaved result too, so it has to wait as well.
  await expect(files.write({ result: 1, link: true })).rejects.toThrow('full')
  expect(disk.data).toBeUndefined()
  disk.full = false
  await vi.advanceTimersByTimeAsync(5000)
  expect(disk).toMatchObject({ game: true, data: { result: 1, link: true } })
})
it('writes a link at once', async () => {
  const { disk, files } = setup()
  disk.full = true
  await files.write({ result: 0, link: true })
  expect(disk.data).toEqual({ result: 0, link: true })
})
it('lets a new game wait for its link, but not for an earlier result', async () => {
  const { disk, files } = setup()
  void files.write({ result: 0, link: true })
  await files.linked()
  expect(disk.data).toEqual({ result: 0, link: true })
  disk.full = true
  files.write({ result: 1 }).catch(() => {})
  files.write({ result: 1, link: true }).catch(() => {})
  await files.linked() // or the game and the result would wait for each other
  expect(disk.data).toEqual({ result: 0, link: true })
})
it('tries a failed result again at once when the app closes', async () => {
  const { disk, files } = setup()
  disk.full = true
  await expect(files.write({ result: 1 })).rejects.toThrow('full')
  await expect(files.settled()).rejects.toThrow('full')
  disk.full = false
  await files.settled()
  expect(disk).toMatchObject({ game: true, data: { result: 1 } })
})
it('says when a link could not be written, and tries again when asked', async () => {
  let full = true
  const files = afterGames<Data>(async () => {}, async () => {
    if (full) throw new Error('full')
  }, (data) => !!data.link)
  files.write({ result: 0, link: true }).catch(() => {})
  await expect(files.linked()).rejects.toThrow('full')
  await expect(files.linked()).rejects.toThrow('full')
  full = false
  await files.linked()
})
