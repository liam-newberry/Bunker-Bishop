import { describe, expect, it } from 'vitest'
import { createTree, readFen } from './tree'

describe('analysis board', () => {
  it('plays, goes back, and replaces what followed a new move', () => {
    const tree = createTree()
    expect(['e2e4', 'e7e5', 'g1f3'].map((m) => tree.play(m))).toEqual([true, true, true])
    tree.go(1)
    tree.play('e7e5') // the same move keeps the rest
    expect([tree.at, tree.steps.length]).toEqual([2, 4])
    tree.go(1)
    tree.play('c7c5')
    expect(tree.steps.map((s) => s.san)).toEqual([undefined, 'e4', 'c5'])
    expect(tree.play('a1a8')).toBe(false)
    tree.go(-5)
    expect(tree.at).toBe(0)
    tree.go(Infinity)
    expect(tree.at).toBe(2)
  })

  it('names the opening, and keeps the name after leaving the book', () => {
    const tree = createTree()
    expect(tree.opening).toBe('')
    for (const m of ['e2e4', 'c7c5']) tree.play(m)
    expect(tree.opening).toBe('Sicilian Defense')
    for (const m of ['h2h4', 'h7h5', 'h1h3', 'a7a6']) tree.play(m)
    expect(tree.opening).toMatch(/^Sicilian Defense/)
  })

  it('castles however the move is written', () => {
    for (const uci of ['e1g1', 'e1h1']) {
      const tree = createTree('4k3/8/8/8/8/8/8/4K2R w K - 0 1')
      expect(tree.play(uci)).toBe(true)
      expect(tree.now.san).toBe('O-O')
    }
  })

  it('reads a pasted position, or says what is wrong with it', () => {
    expect(readFen(' 4k3/8/8/8/8/8/8/4K2R w K - 0 1\n')).toBe('4k3/8/8/8/8/8/8/4K2R w K - 0 1')
    expect(() => readFen('hello')).toThrow('not a position')
    expect(() => readFen('8/8/8/8/8/8/8/4K3 w - - 0 1')).toThrow('not possible')
  })
})
