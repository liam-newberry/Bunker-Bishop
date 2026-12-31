import { beforeEach, expect, it, vi } from 'vitest'
import { fromUci } from './fixtures'

const made: { open: boolean; answer: () => void }[] = []
vi.mock('./engine', async (real) => ({
  ...(await real<object>()),
  createStockfish: () => {
    let waiting: [(e: object) => void, (e: Error) => void] | undefined
    const engine = { open: true, answer: () => waiting?.[0]({ cp: 0, best: 'e2e4' }) }
    made.push(engine)
    return {
      evaluate: () => (engine.open ? new Promise((yes, no) => (waiting = [yes, no])) : Promise.reject(new Error('closed'))),
      close: () => ((engine.open = false), waiting?.[1](new Error('closed'))),
    }
  },
}))
const { botThinks, createReview } = await import('./review')

const game = fromUci(['e2e4', 'e7e5'])
const open = () => made.filter((e) => e.open).length
const settle = () => new Promise((r) => setTimeout(r, 5))
const finish = async () => {
  for (let i = 0; i < 20; i++) {
    made.filter((e) => e.open).forEach((e) => e.answer())
    await settle()
  }
}
beforeEach(() => void (made.length = 0))

it('runs one review at a time, yours before the quiet one, which then starts over', async () => {
  const order: string[] = []
  const quiet = createReview(undefined, true).review(game, () => {}).then((r) => order.push(`quiet ${r.length}`))
  await settle()
  const each = open()
  expect(each).toBeGreaterThan(0)
  const other = createReview(undefined, true).review(game, () => {}).then((r) => order.push(`other ${r.length}`))
  const yours = createReview().review(game, () => {}).then((r) => order.push(`yours ${r.length}`))
  await settle()
  expect(open()).toBe(each)
  await finish()
  await Promise.all([quiet, other, yours])
  expect(order[0]).toBe('yours 2')
  expect(order.slice(1).sort()).toEqual(['other 2', 'quiet 2'])
  expect(open()).toBe(0)
})

it('lets the next one go after one is stopped, running or waiting', async () => {
  const [first, second, third] = [createReview(), createReview(), createReview(undefined, true)]
  const ends = [first, second].map((r) => r.review(game, () => {}).then(() => 'done', () => 'stopped'))
  const last = third.review(game, () => {})
  await settle()
  second.cancel()
  first.cancel()
  await settle()
  await finish()
  expect(await Promise.all(ends)).toEqual(['stopped', 'stopped'])
  expect(await last).toHaveLength(2)
  expect(open()).toBe(0)
})

it('does not keep you waiting for the bot, when a quiet one was', async () => {
  let moved = () => {}
  const bot = botThinks.hold(() => new Promise<void>((resolve) => (moved = resolve)))
  const quiet = createReview(undefined, true).review(game, () => {})
  await settle()
  expect(open()).toBe(0)
  const yours = createReview().review(game, () => {})
  await finish()
  expect(await Promise.race([yours, settle().then(() => 'still waiting')])).toHaveLength(2)
  moved()
  await bot
  await finish()
  expect(await quiet).toHaveLength(2)
  expect(open()).toBe(0)
})
