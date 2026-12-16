import { expect, it } from 'vitest'
import { render, soundFor } from './sound'

it('picks the sound from the move notation', () => {
  expect(['e4', 'Nxf3', 'O-O-O', 'Qh5+', 'Qxf7#'].map(soundFor)).toEqual(['move', 'capture', 'castle', 'check', 'mate'])
})

it('makes short sounds that are audible and do not clip', () => {
  for (const sound of ['move', 'capture', 'castle', 'check', 'mate', 'low', 'brilliant'] as const) {
    const samples = render(sound, 44100)
    const peak = samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0)
    expect(peak, sound).toBeGreaterThan(0.2)
    expect(peak, sound).toBeLessThan(1)
    expect(samples.length).toBeLessThanOrEqual(sound === 'brilliant' ? 66150 : 22050)
  }
})
