import type { Board } from 'chessops/board'
import type { Color, Role } from 'chessops/types'
import { opposite } from 'chessops/util'

const PIECES: [Role, number, number, string][] = [
  // role, how many at the start, points, picture
  ['pawn', 8, 1, '♟'], ['knight', 2, 3, '♞'], ['bishop', 2, 3, '♝'], ['rook', 2, 5, '♜'], ['queen', 1, 9, '♛'],
]

/** What `color` has captured, and how many points it is ahead. */
export function material(board: Board, color: Color) {
  const count = (c: Color, role: Role) => board[c].intersect(board[role]).size()
  let captured = ''
  let lead = 0
  // Extra pieces came from promotions: those pawns weren't captured.
  const enemy = opposite(color)
  const promoted = PIECES.slice(1).reduce((n, [role, start]) => n + Math.max(0, count(enemy, role) - start), 0)
  for (const [role, start, points, picture] of PIECES) {
    const gone = start - count(enemy, role) - (role === 'pawn' ? promoted : 0)
    captured += picture.repeat(Math.max(0, gone))
    lead += points * (count(color, role) - count(opposite(color), role))
  }
  return { captured, lead }
}
