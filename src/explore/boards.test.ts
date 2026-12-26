import { expect, it, vi } from 'vitest'
import { freeName, put, type Named } from './boards'
import { createTree } from './tree'

vi.mock('@tauri-apps/plugin-fs', () => ({ BaseDirectory: {} }))

it('puts a board back as it was, move on screen and all', () => {
  const tree = createTree()
  for (const uci of ['e2e4', 'e7e5', 'g1f3']) tree.play(uci)
  tree.go(1)
  const other = createTree()
  expect(other.open(JSON.parse(JSON.stringify(tree.board)))).toBe(true)
  expect(other.steps).toEqual(tree.steps)
  expect(other.at).toBe(1)
})
it('puts side lines back in order, with the same move on screen', () => {
  const tree = createTree()
  const play = (at: number, ...moves: string[]) => (tree.go(at), moves.forEach((m) => tree.play(m)))
  play(0, 'e2e4', 'e7e5', 'g1f3')
  expect(tree.board.lines).toBeUndefined()
  play(1, 'c7c5', 'g1f3', 'd7d6')
  play(3, 'b8c6', 'd2d4')
  play(0, 'd2d4')
  tree.go(0)
  play(0, 'e2e4', 'c7c5', 'g1f3', 'b8c6')
  const saved = JSON.parse(JSON.stringify(tree.board))
  expect(saved.lines).toHaveLength(4)
  const other = createTree()
  expect(other.open(saved)).toBe(true)
  expect(other.steps[0]).toEqual(tree.steps[0])
  expect([other.steps, other.at]).toEqual([tree.steps, 4])
  expect(other.now.san).toBe('Nc6')
})
it('keeps the other lines when one is damaged', () => {
  const tree = createTree()
  expect(tree.open({ start: tree.now.fen, moves: ['e2e4'], at: 1, lines: [['e2e4'], ['d2d4', 'd2d4'], ['c2c4', 'e7e5']] })).toBe(false)
  expect(tree.steps[0].next.map((s) => s.san)).toEqual(['e4', 'd4', 'c4'])
  expect(tree.now.san).toBe('e4')
})
it('keeps what it can of a damaged one', () => {
  const tree = createTree()
  expect(tree.open({ start: tree.now.fen, moves: ['e2e4', 'e2e4', 'd7d5'], at: 9 })).toBe(false)
  expect(tree.steps.map((s) => s.san)).toEqual([undefined, 'e4'])
  expect(tree.at).toBe(1)
  expect(() => tree.open({ start: 'nonsense', moves: [], at: 0 })).toThrow()
})
it('suggests a name that replaces nothing', () => {
  const all = [{ name: 'Italian' }, { name: 'Italian 2' }] as Named[]
  expect(freeName(all, 'Italian')).toBe('Italian 3')
  expect(freeName(all, 'French')).toBe('French')
})
it('replaces a board of the same name', () => {
  const board = (name: string, at = 0) => ({ name, at }) as Named
  expect(put([board('a'), board('b')], board('b', 3))).toEqual([board('b', 3), board('a')])
})
