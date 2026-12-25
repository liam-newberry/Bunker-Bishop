import { expect, it } from 'vitest'
import { finishUp, onClosing } from './closing'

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
