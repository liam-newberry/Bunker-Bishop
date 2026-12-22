import { expect, it } from 'vitest'
import { Chess } from 'chessops/chess'
import { makeFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
import { fromPgn } from '../pgn/pgn'
import { openingName } from './opening'

function named(line: string, shown?: number) {
  const { moves } = fromPgn(`[Result "*"]\n\n${line} *`)
  const pos = Chess.default()
  for (const m of moves) pos.play(parseUci(m.uci)!)
  return openingName(moves, shown ?? moves.length, makeFen(pos.toSetup()))
}

it('names the opening as it goes, and keeps the name once out of the book', () => {
  expect(named('1. e4')).toBe('King\'s Pawn Game')
  expect(named('1. e4 c5')).toBe('Sicilian Defense')
  expect(named('1. e4 c5 2. a4 a5 3. h4 h5 4. Ra3 Ra6')).toContain('Sicilian Defense')
})

it('follows the board when looking back', () => {
  expect(named('1. e4 c5', 1)).toBe('King\'s Pawn Game')
  expect(named('1. e4 c5', 0)).toBe('')
})

it('has nothing to say before the first move', () => {
  expect(openingName([], 0, makeFen(Chess.default().toSetup()))).toBe('')
})
