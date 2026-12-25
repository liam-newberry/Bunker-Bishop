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
