import { Chess } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { describe, expect, it } from 'vitest'
import { inStyle, isStyle, restyle, STYLES, taste, type Style } from './style'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const all = Object.keys(STYLES) as Style[]
const position = (fen: string) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap()

describe('styles', () => {
  it('keep every move listed, never add one people would not play, and add up to 1', () => {
    const odds = { e2e4: 0.5, d2d4: 0.3, g1f3: 0.19, h2h4: 0.01, a2a4: 0 }
    for (const style of all) {
      const styled = restyle(START, odds, style)
      expect(Object.keys(styled)).toEqual(Object.keys(odds))
      expect(Object.values(styled).reduce((a, b) => a + b)).toBeCloseTo(1)
      expect(styled.a2a4).toBe(0)
      if (style !== 'Human') expect(styled.h2h4).toBe(0)
    }
  })

  it('still move when nothing is likely', () => {
    const odds = Object.fromEntries(['a2a3', 'b2b3', 'c2c3'].map((m) => [m, 0.001]))
    for (const style of all) expect(Object.keys(odds)).toContain(inStyle(START, { uci: 'a2a3', probabilities: odds }, style).uci)
  })

  it('leave the plain bot exactly as it was', () => {
    const move = { uci: 'e2e4', probabilities: { e2e4: 1 } }
    expect(inStyle(START, move)).toBe(move)
  })

  it('sharpen or flatten the choice', () => {
    const odds = { e2e4: 0.6, d2d4: 0.4 }
    expect(restyle(START, odds, 'Focused').e2e4).toBeGreaterThan(0.6)
    expect(restyle(START, odds, 'Trickster').e2e4).toBeLessThan(0.6)
  })

  it('attackers like checks and keep queens on; solid players castle and trade', () => {
    const check = position('4k3/8/8/8/8/8/8/R3K3 w Q - 0 20')
    expect(taste(check, 'a1a8', 'Attacker')).toBeGreaterThan(taste(check, 'a1a2', 'Attacker'))
    const queens = position('3qk3/8/8/8/8/8/8/3QK3 w - - 0 20')
    expect(taste(queens, 'd1d8', 'Solid')).toBeGreaterThan(taste(queens, 'd1d8', 'Attacker'))
    const castle = position('4k3/8/8/8/8/8/8/4K2R w K - 0 20')
    expect(taste(castle, 'e1g1', 'Solid')).toBeGreaterThan(taste(castle, 'e1f1', 'Solid'))
  })

  it('knows its own names only', () => {
    expect([isStyle('Solid'), isStyle('toString'), isStyle(undefined)]).toEqual([true, false, false])
  })
})
