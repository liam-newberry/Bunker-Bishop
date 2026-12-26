import { expect, it } from 'vitest'
import { closeDown, finishUp, onClosed, onClosing } from './closing'

it('says whether everything was saved, after a second try', async () => {
  let failures = 1
  const done = onClosing(async () => {
    if (failures-- > 0) throw new Error('full')
  })
  expect(await finishUp()).toBe(true)
  failures = 2
  expect(await finishUp()).toBe(false)
  done()
  const never = onClosing(() => new Promise(() => {}))
  expect(await finishUp(10)).toBe(false)
  never()
  expect(await finishUp()).toBe(true)
})

it('does the last thing once everything is saved, and only once', async () => {
  const order: string[] = []
  const done = onClosing(async () => void order.push('saved'))
  onClosed(async () => {
    await new Promise((go) => setTimeout(go, 10))
    order.push('last')
    throw new Error('still closes')
  })
  await Promise.all([closeDown(), closeDown()])
  expect(order).toEqual(['saved', 'last'])
  done()
  const full = onClosing(async () => Promise.reject(new Error('full')))
  await closeDown()
  expect(order).toEqual(['saved', 'last'])
  full()
  onClosed(async () => {})
})
