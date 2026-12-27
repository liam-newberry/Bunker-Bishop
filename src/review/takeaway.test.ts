import { expect, it } from 'vitest'
import { LESSONS } from '../lessons/lessons'
import type { MoveClass, ReviewedMove } from '../types'
import type { Evaluation } from './engine'
import { takeaway, type Moment } from './takeaway'

const graded = (cls: MoveClass, winDrop = 0): ReviewedMove => ({ cls, winDrop, bestUci: '', cpWhite: 0, accuracy: cls === 'best' ? 100 : 40 })
const moment = (ply: number, name: string, fen: string, uci: string, before: Evaluation, after: Evaluation, grade: ReviewedMove): Moment => ({ ply, name, fen, uci, before, after, graded: grade })
const fine = (ply: number) => moment(ply, 'x', '', '', { cp: 0, best: '' }, { cp: 0, best: '' }, graded('best'))

// Fool's mate: 2.g4 lets in Qh4#.
const FOOL = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2'
const mated = moment(2, '2.g4', FOOL, 'g2g4', { cp: -70, best: 'b1c3', pv: ['b1c3'] }, { cp: 10000, mate: 1, best: 'd8h4', pv: ['d8h4'] }, graded('blunder', 43))
// A knight left where a pawn takes it.
const KNIGHT = 'rnbqkbnr/ppp1pppp/8/3p4/8/2N5/PPPPPPPP/R1BQKBNR w KQkq - 0 2'
const dropped = (ply: number, winDrop = 25) =>
  moment(ply, `${ply / 2 + 1}.Ne4`, KNIGHT, 'c3e4', { cp: 20, best: 'd2d4', pv: ['d2d4'] }, { cp: 280, best: 'd5e4', pv: ['d5e4', 'd2d3'] }, graded('blunder', winDrop))

it('teaches the move that cost the most, even in a short game', () => {
  const found = takeaway([fine(0), mated])!
  expect(found).toMatchObject({ ply: 2, retry: true, puzzles: 'defensiveMove' })
  expect(found.text).toBe('The move to learn from is 2.g4. This allows Qh4#, which is checkmate. Nc3 was stronger.')
  expect(found.tip).toContain('every check')
})

it('names the kind of mistake, and says when it came up again', () => {
  expect(takeaway([dropped(2)])).toMatchObject({ ply: 2, puzzles: 'hangingPiece' })
  expect(takeaway([dropped(2)])!.tip).not.toContain('came up')
  expect(takeaway([dropped(2), dropped(4, 30), mated])!.ply).toBe(2) // the mate cost more
  expect(takeaway([dropped(2), dropped(4, 30)])).toMatchObject({ ply: 4, tip: expect.stringContaining('came up twice') })
})

it('prefers a mistake with a clear reason, and offers no puzzles without one', () => {
  const quiet = (winDrop: number) => moment(6, '4.a3', KNIGHT, 'a2a3', { cp: 100, best: 'd2d4', pv: ['d2d4'] }, { cp: 90, best: 'e7e5', pv: ['e7e5'] }, graded('mistake', winDrop))
  expect(takeaway([dropped(2), quiet(30)])!.ply).toBe(2)
  expect(takeaway([dropped(2), quiet(50)])!.ply).toBe(6)
  expect(takeaway([quiet(20)])!.puzzles).toBeUndefined()
})

it('praises a clean game, and stays quiet when nothing stands out', () => {
  const star = moment(4, '3.d4', KNIGHT, 'd2d4', { cp: 20, best: 'd2d4', pv: ['d2d4'] }, { cp: -30, best: 'g8f6', pv: ['g8f6'] }, graded('great'))
  const found = takeaway([...Array.from({ length: 20 }, (_, i) => fine(i * 2)), star])!
  expect(found.text).toContain('You played well. No big errors. Your best moment was 3.d4.')
  expect(found.retry).toBeUndefined()
  expect(takeaway([fine(0), fine(2)])).toBeUndefined()
})

it('says so when the board was not what lost the game', () => {
  expect(takeaway([dropped(2)], { lost: true, end: 80 })!.text).toContain('still better')
  expect(takeaway([dropped(2)], { lost: true, end: 50 })!.text).toContain('about even')
  expect(takeaway([dropped(2)], { lost: true, end: 20 })!.ply).toBe(2)
})

it('only offers kinds of puzzles the lessons use too', () => {
  const kinds = new Set(LESSONS.map((l) => l.theme))
  for (const kind of ['hangingPiece', 'fork', 'skewer', 'discoveredAttack', 'doubleCheck', 'trappedPiece', 'capturingDefender', 'pin', 'promotion', 'defensiveMove', 'mateIn1', 'mateIn2']) expect(kinds).toContain(kind)
})

it('speaks of the clock only when there was one, and of pawn races only with pawns alone', () => {
  expect(takeaway([dropped(2)], { lost: true, end: 50 })!.tip).not.toContain('clock')
  expect(takeaway([dropped(2)], { lost: true, end: 50, timed: true })!.tip).toContain('clock')
  const quiet = (fen: string, uci: string) => takeaway([moment(80, '41.Ke1', fen, uci, { cp: 100, best: 'e2e3', pv: ['e2e3'] }, { cp: 90, best: 'e7e6', pv: ['e7e6'] }, graded('mistake', 30))])!.tip
  expect(quiet('8/4k3/8/8/8/8/P3K3/8 w - - 0 41', 'e2e1')).toContain('pawns')
  expect(quiet('r7/4k3/8/8/8/8/P3K3/R7 w - - 0 41', 'e2e1')).not.toContain('pawns')
})
