import { afterEach, expect, it, vi } from 'vitest'
import { getter, OFFLINE } from './get'

const online = (onLine: boolean) => vi.stubGlobal('navigator', { onLine })
const reply = (action: (init: RequestInit) => Promise<Response>) => {
  const fetch = vi.fn((_: string, init: RequestInit) => action(init))
  vi.stubGlobal('fetch', fetch)
  return fetch
}
const get = (stop = new AbortController()) => getter('Lichess', stop.signal)('https://lichess.org/x')
afterEach(() => (vi.unstubAllGlobals(), vi.useRealTimers()))

it('does not even try while offline', async () => {
  online(false)
  const fetch = reply(async () => new Response('x'))
  await expect(get()).rejects.toThrow(OFFLINE)
  expect(fetch).not.toHaveBeenCalled()
})

it('explains each kind of failure', async () => {
  online(true)
  reply(async () => Promise.reject(new TypeError('Load failed')))
  await expect(get()).rejects.toThrow("Couldn't reach Lichess")
  for (const [status, words] of [[404, 'no player'], [429, 'Wait a minute'], [503, 'error 503']] as const) {
    reply(async () => new Response('', { status }))
    await expect(get()).rejects.toThrow(words)
  }
  // The connection goes halfway through.
  reply(async () => (online(false), new Response(new ReadableStream({ pull: (c) => c.error(new TypeError('lost')) }))))
  await expect(get()).rejects.toThrow(OFFLINE)
})

const hang = (init: RequestInit) => new Promise<Response>((_, no) => init.signal!.addEventListener('abort', () => no(new DOMException('', 'AbortError'))))

it('gives up on a silent site, and stops when told', async () => {
  online(true)
  vi.useFakeTimers()
  reply(hang)
  const silent = expect(get()).rejects.toThrow("Couldn't reach Lichess")
  await vi.advanceTimersByTimeAsync(30_000)
  await silent
  const stop = new AbortController()
  const stopped = expect(get(stop)).rejects.toThrow()
  stop.abort()
  await stopped
})

it('returns all the text, piece by piece', async () => {
  online(true)
  reply(async () => new Response('one\ntwo'))
  expect(await get()).toBe('one\ntwo')
})
