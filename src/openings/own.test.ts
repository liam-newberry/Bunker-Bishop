import { describe, expect, it } from 'vitest'
import { add, movesAt, type Index } from '../explore/mine'
import type { GameRecord } from '../types'
import { LINES, readMoves, spot } from './lines'
import { keep, ownLines, strays, trimmed, type Own } from './own'

const own: Own = { id: '1', name: 'Mine', side: 'white', moves: 'e4 e5 Nf3 Nc6 d4', note: 'Open it up.' }
const game = (moves: string, white = 'You', black = 'Bot (1200)') => ({ moves: readMoves(moves), white, black, result: '1-0', date: '2026.12.25', timeControl: null }) as unknown as GameRecord

describe('your own lines', () => {
  it('become lines to drill, each remembered by itself', () => {
    const [line] = ownLines([own])
    expect([line.name, line.about, line.moves.length]).toEqual(['Mine', 'Open it up.', 5])
    expect(spot(line, line.moves[0])).toContain('own/1 ')
  })
  it('leave out what can not be read, and keep the rest', () => {
    expect(ownLines([{ ...own, moves: 'e4 Ke5' }, own, { ...own, moves: '' }])).toHaveLength(1)
  })
  it('end on your move', () => {
    expect(trimmed(['e4', 'e5'], 'white')).toEqual(['e4'])
    expect(trimmed(['e4', 'e5', 'Nf3'], 'white')).toHaveLength(3)
    expect(trimmed(['e4', 'e5', 'Nf3'], 'black')).toEqual(['e4', 'e5'])
    expect(trimmed(['e4'], 'black')).toEqual([])
    expect(trimmed([], 'white')).toEqual([])
  })
  it('are saved once, under the newest name', () => {
    const [first, ...rest] = keep([own], { ...own, name: 'Scotch' }, '2')
    expect([first.id, first.name, rest.length]).toEqual(['1', 'Scotch', 0])
    expect(keep([own], { ...own, side: 'black', moves: 'e4 c5' }, '2').map((o) => o.id)).toEqual(['2', '1'])
  })
})

describe('where games leave your lines', () => {
  const index: Index = new Map()
  for (const moves of ['e4 e5 Nf3 Nc6 Bb5', 'e4 e5 Nf3 Nc6 Bb5 a6', 'e4 e5 Nf3 Nc6 d4', 'e4 e5 Nc3', 'd4 d5']) add(index, game(moves))
  const at = (side: 'white' | 'black', fen: string) => movesAt(index, side, fen)
  it('counts other moves, the usual ones first, but not your first move', () => {
    const found = strays(ownLines([own]), at)
    expect(found.map((s) => [s.played.san, s.played.won, s.line.moves[s.step].san])).toEqual([['Bb5', 2, 'd4'], ['Nc3', 1, 'Nf3']])
  })
  it('does not count a move that another of your lines plays', () => {
    const ruy = LINES.filter((l) => l.opening.id === 'ruy-lopez')
    expect(strays([...ownLines([own]), ...ruy], at).map((s) => s.played.san)).toEqual(['Nc3'])
  })
})
