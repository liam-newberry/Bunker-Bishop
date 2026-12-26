import { beforeEach, expect, it, vi } from 'vitest'
import { setPref } from '../prefs'
import { createUpdates } from './updates'

const make = (version = '9.0.0') => ({ version, body: '', rawJson: { platforms: { 'darwin-aarch64': { url: `https://github.com/liam-newberry/Bunker-Bishop/releases/download/v${version}/a.tar.gz` } } } as Record<string, unknown>, download: vi.fn(async (on?: (e: never) => void) => {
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
  await updates.closing(true)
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
  await updates.closing(true)
  await updates.closing(true)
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
  await updates.closing(true)
  expect(next.install).not.toHaveBeenCalled()
  await updates.load()
  await updates.closing(true)
  expect(next.install).toHaveBeenCalledTimes(1)
})

it('keeps a finished download when asked again', async () => {
  const [first, second] = [make(), make()]
  const look = vi.fn(async () => second as ReturnType<typeof make> | null).mockResolvedValueOnce(first)
  const updates = createUpdates(look, () => 1, () => {})
  await updates.check()
  await updates.load()
  await updates.check()
  expect(updates.found).toBe(first)
  expect(updates.loaded).toBe(true)
  expect(second.close).toHaveBeenCalled()
})

it('waits on closing for an update that is being installed', async () => {
  const next = make()
  let done = () => {}
  next.install.mockReturnValueOnce(new Promise<void>((go) => (done = go)))
  const updates = createUpdates(async () => next, () => 1, () => {})
  await updates.check()
  await updates.load()
  const order: string[] = []
  void updates.install().then(() => order.push('installed'))
  const closed = updates.closing(false).then(() => order.push('closed')) // also when the last save failed
  await new Promise((go) => setTimeout(go, 5))
  expect(order).toEqual([])
  done()
  await closed
  expect(order).toEqual(['installed', 'closed'])
  expect(next.install).toHaveBeenCalledTimes(1)
})

it('drops an update that is taken back or replaced while it downloads', async () => {
  setPref('update-install', 'on')
  const [bad, fixed] = [make(), make('9.0.1')]
  let arrived = () => {}
  bad.download.mockReturnValueOnce(new Promise<void>((go) => (arrived = go)))
  const look = vi.fn(async (): Promise<ReturnType<typeof make> | null> => null).mockResolvedValueOnce(bad)
  const updates = createUpdates(look, () => 1, () => {})
  const opened = updates.opened()
  await vi.waitFor(() => expect(bad.download).toHaveBeenCalled())
  await updates.check()
  expect(updates.found).toBeUndefined()
  look.mockResolvedValue(fixed)
  await updates.check()
  await updates.load()
  arrived()
  await opened
  expect(bad.close).toHaveBeenCalled()
  expect(updates.found).toBe(fixed)
  await updates.closing(true)
  expect(bad.install).not.toHaveBeenCalled()
  expect(fixed.install).toHaveBeenCalledTimes(1)
})

it('asks once more before installing on closing', async () => {
  setPref('update-install', 'on')
  for (const [answer, installed] of [[null, 0], ['newer', 0], ['offline', 1]] as const) {
    setPref('update-day', '')
    setPref('update-tried', '')
    const next = make()
    const look = vi.fn(async (): Promise<ReturnType<typeof make> | null> => {
      if (answer === 'offline') throw new Error('offline')
      return answer && make('9.0.1')
    }).mockResolvedValueOnce(next)
    const updates = createUpdates(look, () => 1, () => {})
    await updates.opened()
    await updates.closing(true)
    expect(next.install).toHaveBeenCalledTimes(installed)
  }
})

it('downloads only from our own page', async () => {
  for (const url of ['https://example.com/a.tar.gz', 'http://github.com/liam-newberry/Bunker-Bishop/releases/download/v9/a', 'https://github.com/liam-newberry/Bunker-Bishop/releases/download/../../../../other/a', 'https://github.com.example.com/liam-newberry/Bunker-Bishop/releases/download/v9/a', undefined]) {
    const next = { ...make(), rawJson: { platforms: { 'darwin-aarch64': { url } } } }
    const updates = createUpdates(async () => next, () => 1, () => {})
    await expect(updates.check()).rejects.toThrow('our own page')
    expect(updates.found).toBeUndefined()
  }
  await expect(createUpdates(async () => ({ ...make(), rawJson: { url: 'https://example.com' } }), () => 1, () => {}).check()).rejects.toThrow('our own page')
})
