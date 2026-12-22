// The only code in the app that goes online, and only after the user asks for games.
import type { Get } from './sites'

const QUIET_MS = 30_000 // give up when nothing has arrived for this long

export const offline = () => navigator.onLine === false
export const OFFLINE = "You're offline. Games you've already downloaded still work. Connect to the internet to get new ones."

/** `stop` cancels it. */
export function getter(site: string, stop: AbortSignal): Get {
  return async (url, onText) => {
    if (offline()) throw new Error(OFFLINE)
    const quiet = new AbortController()
    let timer = setTimeout(() => quiet.abort(), QUIET_MS)
    const cancel = () => quiet.abort()
    stop.addEventListener('abort', cancel)
    try {
      stop.throwIfAborted()
      const reply = await fetch(url, {
        headers: { Accept: url.startsWith('https://lichess.org/') ? 'application/x-ndjson' : 'application/json' },
        credentials: 'omit',
        signal: quiet.signal,
      })
      if (reply.status === 404 || reply.status === 410) throw new Problem(`${site} has no player with that name.`)
      if (reply.status === 429) throw new Problem(`${site} asks you to slow down. Wait a minute, then try again.`)
      if (!reply.ok) throw new Problem(`${site} is having trouble (error ${reply.status}). Try again later.`)
      const reader = reply.body!.getReader()
      const decoder = new TextDecoder()
      let text = ''
      for (;;) {
        const { done, value } = await reader.read()
        clearTimeout(timer)
        if (done) return text + decoder.decode()
        timer = setTimeout(() => quiet.abort(), QUIET_MS)
        const piece = decoder.decode(value, { stream: true })
        text += piece
        onText?.(piece)
      }
    } catch (error) {
      if (error instanceof Problem || stop.aborted) throw error
      // The browser gives the same error for every kind of failed connection.
      throw new Error(offline() ? OFFLINE : `Couldn't reach ${site}. Check your internet connection and try again.`)
    } finally {
      clearTimeout(timer)
      stop.removeEventListener('abort', cancel)
    }
  }
}

class Problem extends Error {}
