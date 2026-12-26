import { beforeEach, expect, it, vi } from 'vitest'
import { setPref } from '../prefs'
import { createUpdates } from './updates'

const make = (version = '9.0.0') => ({ version, body: '', download: vi.fn(async (on?: (e: never) => void) => {
  on?.({ event: 'Started', data: { contentLength: 10 } } as never)
  on?.({ event: 'Progress', data: { chunkLength: 4 } } as never)
}), install: vi.fn(async () => {}), close: vi.fn(async () => {}) })

beforeEach(() => {
  for (const key of ['update-day', 'update-tried', 'update-install', 'update-check']) setPref(key, '')
})

it('asks once a day while there is nothing new', async () => {
  let day = 1
  const look = vi.fn(async () => null)
  const updates = createUpdates(look, () => day, () => {})
  await updates.opened()
  await updates.opened()
  expect(look).toHaveBeenCalledTimes(1)
  day = 2
  await updates.opened()
  expect(look).toHaveBeenCalledTimes(2)
  setPref('update-check', 'off')
  day = 3
  await updates.opened()
  expect(look).toHaveBeenCalledTimes(2)
})

it('stays quiet offline and asks again next time', async () => {
  const look = vi.fn(async () => Promise.reject(new Error('offline')))
  const updates = createUpdates(look, () => 1, () => {})
  await updates.opened()
  await updates.opened()
  expect(look).toHaveBeenCalledTimes(2)
  await expect(updates.check()).rejects.toThrow('offline')
})

it('only shows a new version, unless automatic updates are on', async () => {
  const next = make()
  const updates = createUpdates(async () => next, () => 1, () => {})
  await updates.opened()
  expect(updates.found).toBe(next)
  await updates.closing()
  expect(next.download).not.toHaveBeenCalled()
  expect(next.install).not.toHaveBeenCalled()
})

it('downloads by itself and installs on closing, once', async () => {
  setPref('update-install', 'on')
  const next = make()
  const updates = createUpdates(async () => next, () => 1, () => {})
  await updates.opened()
  expect(updates.part).toBe(0.4)
  expect(next.install).not.toHaveBeenCalled()
  await updates.closing()
  await updates.closing()
  expect(next.install).toHaveBeenCalledTimes(1)
  // Opened again, still on the old version: it did not take, so it isn't downloaded every time.
  const again = make()
  await createUpdates(async () => again, () => 1, () => {}).opened()
  expect(again.download).not.toHaveBeenCalled()
  const newer = make('9.0.1')
  await createUpdates(async () => newer, () => 1, () => {}).opened()
  expect(newer.download).toHaveBeenCalled()
})

it('installs nothing after a download that was cut off, and can try again', async () => {
  setPref('update-install', 'on')
  const next = make()
  next.download.mockRejectedValueOnce(new Error('cut off'))
  const updates = createUpdates(async () => next, () => 1, () => {})
  await updates.opened()
  await updates.closing()
  expect(next.install).not.toHaveBeenCalled()
  await updates.load()
  await updates.closing()
  expect(next.install).toHaveBeenCalledTimes(1)
})

it('keeps a finished download when asked again', async () => {
  const [first, second] = [make(), make()]
  const look = vi.fn(async () => second).mockResolvedValueOnce(first)
  const updates = createUpdates(look, () => 1, () => {})
  await updates.check()
  await updates.load()
  await updates.check()
  expect(updates.found).toBe(first)
  expect(updates.loaded).toBe(true)
  expect(second.close).toHaveBeenCalled()
})
