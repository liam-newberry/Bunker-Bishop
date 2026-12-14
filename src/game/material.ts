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
  for (const [role, start, points, picture] of PIECES) {
    captured += picture.repeat(Math.max(0, start - count(opposite(color), role)))
    lead += points * (count(color, role) - count(opposite(color), role))
  }
  return { captured, lead }
}
