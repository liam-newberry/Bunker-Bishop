import { expect, it } from 'vitest'
import { fromPgn, toPgn } from '../pgn/pgn'
import type { ReviewedMove } from '../types'
import { annotatedPgn } from './annotate'

const game = fromPgn('[White "You"]\n[Black "Bot (1500)"]\n[Result "0-1"]\n[TimeControl "60+0"]\n\n1. f3 { [%clk 0:00:58] [%emt 0:00:02] } e5 { [%clk 0:00:59] } 2. g4 Qh4# 0-1')
const graded = (cls: ReviewedMove['cls'], cpWhite: number, bestUci: string, opening?: string): ReviewedMove => ({ cls, cpWhite, bestUci, winDrop: 0, accuracy: 50, opening })
const text = annotatedPgn(game, [
  graded('inaccuracy', -85, 'e2e4', 'Barnes Opening'),
  graded('best', -90, 'e7e5'),
  graded('blunder', -10_000, 'd2d4'),
  graded('brilliant', -10_000, 'd8h4'),
])

it('writes marks, scores and better moves into the game', () => {
  expect(text).toContain('1. f3 $6 { Barnes Opening. Inaccuracy. e4 was best. [%eval -0.85] ')
  expect(text).toContain('g4 $4 { Blunder. d4 was best.')
  expect(text).toContain('Qh4# $3')
  expect(text).not.toContain('100.00')
})

it('keeps the clocks, and reads back as the same game', () => {
  expect(text).toContain('[%clk 0:00:58]')
  expect(fromPgn(text)).toEqual(fromPgn(toPgn(game)))
})

it('copes with a review that is shorter than the game', () => {
  expect(fromPgn(annotatedPgn(game, [])).moves.length).toBe(4)
})
