import { expect, it } from 'vitest'
import { parseSquare } from 'chessops/util'
import { position } from '../coach/facts'
import { play } from '../endgames/drills'
import { LESSONS, read } from './lessons'

const ROLES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']

it('has steps that can be played, each ending on your move', () => {
  expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length)
  for (const { id, steps } of LESSONS) {
    expect(steps[0].show, id).toBe(true) // you are always shown the idea first
    for (const step of steps) {
      const moves = read(step)
      expect(moves.length % 2, step.line).toBe(1)
      expect(moves.map((m) => m.san).join(' ')).toBe(step.line) // with its check and mate signs
    }
  }
})

it('only talks about pieces that are there', () => {
  for (const { steps } of LESSONS) for (const step of steps) {
    // Before the line for `say`; before or after any of its moves for `after`.
    const fens = [step.fen]
    for (const { uci } of read(step)) fens.push(play(fens[fens.length - 1], uci).fen)
    for (const [text, boards] of [[step.say, [step.fen]], [step.after, fens]] as const)
      for (const [, role, square] of text.matchAll(/(pawn|knight|bishop|rook|queen|king) on ([a-h][1-8])/g)) {
        expect(ROLES).toContain(role)
        expect(boards.some((fen) => position(fen).board.getRole(parseSquare(square)!) === role), text).toBe(true)
      }
  }
})
