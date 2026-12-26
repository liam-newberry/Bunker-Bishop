import { describe, expect, it } from 'vitest'
import { createTree, readFen } from './tree'

describe('analysis board', () => {
  it('plays, goes back, and begins a side line with a new move', () => {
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

  it('keeps every line, and finds a move played before', () => {
    const tree = createTree()
    const play = (at: number, ...moves: string[]) => (tree.go(at), moves.forEach((m) => tree.play(m)))
    const sans = (steps: { san?: string }[]) => steps.map((s) => s.san)
    play(0, 'e2e4', 'e7e5', 'g1f3')
    play(1, 'c7c5', 'b1c3')
    play(1, 'e7e5') // back in the first line, with what followed
    expect(sans(tree.steps)).toEqual([undefined, 'e4', 'e5', 'Nf3'])
    play(1, 'c7c5')
    expect(sans(tree.steps)).toEqual([undefined, 'e4', 'c5', 'Nc3'])
    expect(sans(tree.steps[1].next)).toEqual(['e5', 'c5'])
    const [root, e4] = tree.steps
    tree.show([root, e4, e4.next[0]])
    expect([tree.at, tree.now.san, tree.steps.length]).toEqual([2, 'e5', 4])
  })

  it('takes out a move and what follows, and the next line moves up', () => {
    const tree = createTree()
    for (const m of ['e2e4', 'e7e5', 'g1f3']) tree.play(m)
    tree.go(1)
    tree.play('c7c5')
    tree.show([...tree.steps.slice(0, 2), tree.steps[1].next[0]])
    tree.cut()
    expect([tree.now.san, tree.at]).toEqual(['e4', 1])
    expect(tree.steps.map((s) => s.san)).toEqual([undefined, 'e4', 'c5'])
    tree.go(0)
    tree.cut()
    expect(tree.steps).toHaveLength(3)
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
