import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createBot } from './bot'

let made: FakeWorker[] = []
class FakeWorker {
  stopped = false
  onmessage?: (event: { data: object }) => void
  onerror?: (event: { message: string }) => void
  asked: number[] = []
  constructor() {
    made.push(this)
  }
  postMessage({ id }: { id: number }) {
    this.asked.push(id)
  }
  answer = () => this.onmessage?.({ data: { id: this.asked.shift() } })
  terminate() {
    this.stopped = true
  }
}

beforeEach(() => {
  made = []
  vi.stubGlobal('Worker', FakeWorker)
  vi.useFakeTimers()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('lets the model go after a quiet minute, and loads it again when asked', async () => {
  const bot = createBot()
  const first = bot.load()
  made[0].answer()
  await first
  vi.advanceTimersByTime(59_000)
  expect(made[0].stopped).toBe(false)
  vi.advanceTimersByTime(2_000)
  expect(made[0].stopped).toBe(true)
  const second = bot.load()
  made[1].answer()
  await second
  expect(made).toHaveLength(2)
})

test('never stops while a question is waiting', () => {
  const bot = createBot()
  void bot.load()
  made[0].answer()
  void bot.load()
  vi.advanceTimersByTime(600_000)
  expect(made).toHaveLength(1)
  expect(made[0].stopped).toBe(false)
})

test('starts afresh after a crash', async () => {
  const bot = createBot()
  const lost = bot.load()
  made[0].onerror?.({ message: 'gone' })
  await expect(lost).rejects.toThrow('gone')
  const next = bot.load()
  made[1].answer()
  await next
})
