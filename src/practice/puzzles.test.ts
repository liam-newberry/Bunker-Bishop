import { describe, expect, it } from 'vitest'
import type { Lesson, Studied } from '../improve/lessons'
import { due, learned, puzzles, record, today, type Progress } from './puzzles'

const lesson = (ply: number, lost: number, clear = true, best = `e2e${ply}`): Lesson => ({ ply, lost, clear, best, fen: '', uci: 'e2e3', theme: 'fork', phase: 'opening', low: false })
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
