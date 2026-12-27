import { describe, expect, it } from 'vitest'
import type { Lesson, Studied } from '../improve/lessons'
import { due, learned, puzzles, record, repeats, today, type Progress } from './puzzles'

const lesson = (ply: number, lost: number, clear = true, best = `e2e${ply}`): Lesson => ({ ply, lost, clear, best, fen: `position-${ply}-${lost} w - - 0 1`, uci: 'e2e3', theme: 'fork', phase: 'opening', low: false })
const game = (...lessons: Lesson[]): Studied => ({ at: '2026.12.01', against: 'Bot', lessons, moves: { opening: [0, 0], middlegame: [0, 0], endgame: [0, 0] }, low: [0, 0], calm: [0, 0] })
const all = puzzles({ a: game(lesson(4, 20), lesson(8, 60), lesson(10, 90, false)), b: game(lesson(4, 40)) })

describe('puzzles', () => {
  it('skips positions with several good moves', () => expect(all.map((p) => p.id)).toEqual(['a#4', 'a#8', 'b#4']))
  it('names a puzzle the same whichever account it came through', () => {
    expect(puzzles({ 'lichess:x:white': game(lesson(4, 20)) }).map((p) => p.id)).toEqual(['lichess:x#4'])
  })
  it('makes one puzzle of a chance missed twice', () => {
    expect(puzzles({ a: game(lesson(20, 30, true, 'd3g6'), lesson(22, 50, true, 'e4g6'), lesson(24, 50, true, 'd3g6')) }).map((p) => p.id)).toEqual(['a#22'])
  })
  it('keeps two chances on the same square far apart', () => {
    expect(puzzles({ a: game(lesson(12, 30, true, 'e4d5'), lesson(48, 50, true, 'c3d5')) }).map((p) => p.id)).toEqual(['a#12', 'a#48'])
  })
  describe('a mistake you repeat', () => {
    const at = (move: number, over: Partial<Lesson> = {}): Lesson => ({ ...lesson(6, 20), fen: `same w KQkq - ${move} ${move}`, ...over })
    const [a, b, c] = [game(at(4)), game(at(4)), game(at(5))] // a move later is still the same position
    it('is one puzzle, from the newest game', () => {
      expect(puzzles({ a, b, c })).toMatchObject([{ id: 'a#6', times: 3, ago: 0 }])
      expect(puzzles({ x: game(lesson(4, 9)), a, b, c }).at(-1)).toMatchObject({ id: 'a#6', times: 3, ago: 1 })
    })
    it('keeps what you learned from an older copy, until you make the mistake again', () => {
      const day = today(new Date(2026, 11, 10))
      const [old, late] = [{ ...a, at: '2026.12.01' }, { ...b, at: '2026.12.05' }]
      const solved = record(record({}, 'old#6', true, day - 3), 'old#6', true, day) // on the 10th
      const kept = puzzles({ late, old }, solved)
      expect(kept).toMatchObject([{ id: 'old#6', times: 2 }])
      expect([learned(kept, solved), due(kept, solved, day + 1).length, due(kept, solved, day + 3).length]).toEqual([1, 0, 1])
      const again = puzzles({ again: { ...a, at: '2026.12.12' }, late, old }, solved)
      expect(again).toMatchObject([{ id: 'again#6', times: 3 }])
      expect(due(again, solved, day + 2)).toHaveLength(1)
    })
    it('comes back when you make it again later the same day', () => {
      const day = today(new Date(2026, 11, 10))
      const game1 = { ...a, at: '2026.12.10' }
      const [before] = puzzles({ game1 })
      const solved = record({ [before.id]: { level: 2, due: day } }, before.id, true, day, before.day)
      expect(due(puzzles({ game1 }, solved), solved, day)).toEqual([])
      for (const book of [{ game2: game1, game1 }, { game1, game2: game1 }]) { // games of one day can come in any order
        const again = due(puzzles(book, solved), solved, day)
        expect(again).toMatchObject([{ id: 'game2#6', times: 2 }])
        const both = record(solved, 'game2#6', true, day, again[0].day)
        expect(due(puzzles(book, both), both, day)).toEqual([])
      }
      const { seen: _, ...older } = solved[before.id] // kept by beta 4
      expect(puzzles({ game2: game1, game1 }, { [before.id]: older })).toMatchObject([{ id: 'game1#6' }])
    })
    it('costs the average of its games', () => {
      expect(puzzles({ a: game(at(4, { lost: 10 })), b: game(at(4, { lost: 40 })) })).toMatchObject([{ lost: 25 }])
    })
    it('needs three games, the same side of the board, and the same move', () => {
      expect(repeats(puzzles({ a, b }))).toEqual([])
      expect(repeats(puzzles({ a: game(at(4), at(9)), b }))).toEqual([]) // twice in one game
      expect(repeats(puzzles({ a, b, c: game(at(4, { uci: 'e2e4', best: 'd2d4' })) }))).toEqual([])
      expect(repeats(puzzles({ a, b, c: game(at(4, { fen: 'same w - - 0 4' })) }))).toEqual([]) // castling was gone
      expect(repeats(puzzles({ a, b, c }))).toHaveLength(1)
    })
    it('counts with several good moves too, but never when it was the best move', () => {
      const vague = (best?: string) => game(at(4, { clear: false, ...(best && { best }) }))
      expect(repeats(puzzles({ a: vague(), b: vague(), c: vague() }))).toHaveLength(1)
      expect(puzzles({ a: vague(), b: vague() })).toEqual([])
      expect(puzzles({ a: vague('e2e3'), b: vague('e2e3'), c: vague('e2e3') })).toEqual([])
    })
    it('is forgotten once it has not happened for long, and goes by what it cost in all', () => {
      const quiet = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`q${i}`, game()]))
      expect(repeats(puzzles({ ...quiet, a, b, c }))).toEqual([])
      const big = () => game(lesson(8, 50))
      expect(repeats(puzzles({ a, b, c, d: big(), e: big(), f: big() })).map((p) => p.id)).toEqual(['d#8', 'a#6'])
    })
  })
  it('puts what is due first, then new ones by cost', () => {
    const progress: Progress = { 'a#4': { level: 1, due: 9 } }
    expect(due(all, progress, 10).map((p) => p.id)).toEqual(['a#4', 'a#8', 'b#4'])
    expect(due(all, progress, 8).map((p) => p.id)).toEqual(['a#8', 'b#4'])
  })
  it('waits longer after each unaided solve, and starts over after help', () => {
    let p = record({}, 'x', true, 100)
    expect(p.x).toEqual({ level: 1, due: 101 })
    p = record(p, 'x', true, 101)
    expect(p.x).toEqual({ level: 2, due: 104 })
    for (let i = 0; i < 9; i++) p = record(p, 'x', true, 200)
    expect(p.x.due).toBe(260)
    expect(record(p, 'x', false, 300).x).toEqual({ level: 0, due: 301 })
  })
  it('counts what is learned', () => expect(learned(all, { 'a#4': { level: 2, due: 1 }, 'a#8': { level: 1, due: 1 } })).toBe(1))
  it('numbers days by the local calendar', () => expect(today(new Date(2026, 11, 22, 0, 5)) - today(new Date(2026, 11, 21, 23, 55))).toBe(1))
})
