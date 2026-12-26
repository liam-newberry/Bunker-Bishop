import { expect, it } from 'vitest'
import { finishUp, leave, onClosed, onClosing } from './closing'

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
  onClosed(async (saved) => {
    await new Promise((go) => setTimeout(go, 10))
    order.push(`last ${saved}`)
    throw new Error('still closes')
  })
  const end = () => order.push('end')
  await Promise.all([leave(end), leave(end)])
  expect(order).toEqual(['saved', 'last true', 'end'])
  done()
})

it('lets you decide when something can’t be saved', async () => {
  const order: string[] = []
  onClosed(async (saved) => order.push(`last ${saved}`))
  let full = true
  const done = onClosing(async () => {
    if (full) throw new Error('full')
  })
  const end = () => order.push('end')
  await leave(end, async () => '')
  expect(order).toEqual([])
  await leave(end, async () => 'leave')
  expect(order).toEqual(['last false', 'end'])
  await leave(end, async () => ((full = false), 'again'))
  expect(order.slice(2)).toEqual(['last true', 'end'])
  done()
  onClosed(async () => {})
})
