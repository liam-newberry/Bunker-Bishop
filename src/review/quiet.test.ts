import { afterEach, expect, it, vi } from 'vitest'
import { fromUci } from './fixtures'
import { botThinks, createReview } from './review'

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))
afterEach(() => vi.unstubAllGlobals())

it('a quiet review starts no look while the bot thinks, but one you wait for does', async () => {
  let looks = 0
  vi.stubGlobal('Worker', class {
    onmessage?: (event: { data: string }) => void
    postMessage(line: string) {
      if (!line.startsWith('go')) return
      looks++
      setTimeout(() => this.onmessage?.({ data: 'info depth 12 score cp 20 pv a2a3' }))
      setTimeout(() => this.onmessage?.({ data: 'bestmove a2a3' }))
    }
    terminate() {}
  })
  const game = fromUci(['e2e4', 'e7e5', 'g1f3'])
  let moved = () => {}
  const thinking = botThinks.hold(() => new Promise<void>((resolve) => (moved = resolve)))
  const quiet = createReview(undefined, true).review(game, () => {})
  await settle()
  expect(looks).toBe(0)
  moved()
  await thinking
  expect(await quiet).toHaveLength(3)

  const again = botThinks.hold(() => new Promise<void>((resolve) => (moved = resolve)))
  expect(await createReview().review(game, () => {})).toHaveLength(3)
  moved()
  await again
})
