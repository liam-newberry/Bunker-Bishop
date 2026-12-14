import { expect, it } from 'vitest'
import { soundFor } from './sound'

it('picks the sound from the move notation', () => {
  expect(['e4', 'Nxf3', 'Qh5+', 'Qh4#'].map(soundFor)).toEqual(['move', 'move', 'check', 'mate'])
})
