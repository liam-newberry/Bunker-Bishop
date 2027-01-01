import { afterEach, expect, it, vi } from 'vitest'
import { createLive } from './live'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const LATER = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
afterEach(() => vi.unstubAllGlobals())

it('lets a busy engine go once it is done, also if another question follows', async () => {
  let running = 0
  vi.stubGlobal('Worker', class {
    onmessage?: (event: { data: string }) => void
    constructor() {
      running++
    }
    postMessage(line: string) {
      if (!line.startsWith('go')) return
      setTimeout(() => this.onmessage?.({ data: 'info depth 12 score cp 20 pv a2a3' }))
      setTimeout(() => this.onmessage?.({ data: 'bestmove a2a3' }))
    }
    terminate() {
      running--
    }
  })
  const live = createLive()
  const first = live.evaluate(START)
  live.rest(true)
  expect(running).toBe(1)
  await first
  await live.evaluate(LATER)
  await new Promise((resolve) => setTimeout(resolve))
  expect(running).toBe(0)
  live.rest(false)
  await live.evaluate('rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1')
  expect(running).toBe(1) // ready for the next
})
