import { expect, test } from 'vitest'
import { TIME_CONTROLS } from './controls'
import { setupLine } from './setupLine'

const plain = { elo: 1500, style: 'Human', color: 'Random', coach: false, control: TIME_CONTROLS['5+0'] }

test('says what Play will start', () => {
  expect(setupLine(plain)).toEqual({ title: 'Bot (1500)', details: 'Random color · 5 min' })
  expect(setupLine({ ...plain, style: 'Attacker', color: 'White', control: TIME_CONTROLS['3+2'] }).details).toBe('Attacker · You play White · 3 min + 2 sec')
  expect(setupLine({ ...plain, coach: true, control: TIME_CONTROLS['No clock'] })).toEqual({ title: 'Coach (1500)', details: 'Random color · No clock' })
})

test('a named bot has its own style, so none is mentioned', () => {
  expect(setupLine({ ...plain, name: 'Nina', elo: 800, style: 'Attacker' })).toEqual({ title: 'Nina (800)', details: 'Random color · 5 min' })
})

test('a rated game shows the Elo that counts, once it is known', () => {
  expect(setupLine({ ...plain, rated: { clock: 'Blitz', rating: 1210 } })).toEqual({ title: 'Someone near your Elo', details: 'Blitz 1210 · 5 min' })
  expect(setupLine({ ...plain, rated: { clock: 'Blitz' } }).details).toBe('Blitz · 5 min')
})
