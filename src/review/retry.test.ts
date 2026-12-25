import { describe, expect, it } from 'vitest'
import { MATE, type Evaluation } from './engine'
import { solves } from './retry'

const mateInOne: Evaluation = { cp: MATE, mate: 1, best: 'd8h4' }
const even: Evaluation = { cp: 0, best: 'e2e4' }

describe('another try', () => {
  it('never accepts the move that was the mistake', () => {
    expect(solves('a7a6', 'a7a6', 'd8h4', mateInOne, { cp: -1000, best: '' })).toBe(false)
    expect(solves('a2a3', 'a2a3', 'e2e4', even, { cp: 0, best: '' })).toBe(false)
  })
  it('wants a mate when there was a short one, whichever it is', () => {
    expect(solves('b7b6', 'a7a6', 'd8h4', mateInOne, { cp: -1000, best: '' })).toBe(false) // still winning, still missed
    expect(solves('d8g5', 'a7a6', 'd8h4', mateInOne, { cp: -MATE, best: '' })).toBe(true) // mated on the spot
    expect(solves('d8f6', 'a7a6', 'd8h4', mateInOne, { cp: -MATE, mate: -2, best: 'a2a3' })).toBe(true) // a slower mate
  })
  it('does not accept walking into a mate that could be helped', () => {
    const losing: Evaluation = { cp: -900, best: 'e1d1' }
    const mated: Evaluation = { cp: MATE, mate: 1, best: 'd4f3' }
    expect(solves('c4e2', 'h2h3', 'e1d1', losing, mated)).toBe(false)
    expect(solves('c4e2', 'h2h3', 'e1d1', { cp: -MATE, mate: -2, best: 'e1d1' }, mated)).toBe(true) // lost either way
  })
  it('accepts the best move, or one nearly as good', () => {
    expect(solves('e2e4', 'a2a3', 'e2e4', even, { cp: 100, best: '' })).toBe(true)
    expect(solves('d2d4', 'a2a3', 'e2e4', even, { cp: 20, best: '' })).toBe(true)
    expect(solves('h2h4', 'a2a3', 'e2e4', even, { cp: 90, best: '' })).toBe(false)
  })
})
