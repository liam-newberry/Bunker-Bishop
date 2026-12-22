import type { Board } from 'chessops/board'
import type { Color, Role } from 'chessops/types'
import { opposite } from 'chessops/util'

const PIECES: [Role, number, number][] = [
  // role, how many at the start, points
  ['pawn', 8, 1], ['knight', 2, 3], ['bishop', 2, 3], ['rook', 2, 5], ['queen', 1, 9],
]

/** What `color` has captured, and how many points it is ahead. */
export function material(board: Board, color: Color) {
  const count = (c: Color, role: Role) => board[c].intersect(board[role]).size()
  const captured: Role[] = []
  let lead = 0
  // Extra pieces came from promotions: those pawns weren't captured.
  const enemy = opposite(color)
  const promoted = PIECES.slice(1).reduce((n, [role, start]) => n + Math.max(0, count(enemy, role) - start), 0)
  for (const [role, start, points] of PIECES) {
    const gone = start - count(enemy, role) - (role === 'pawn' ? promoted : 0)
    for (let i = 0; i < gone; i++) captured.push(role)
    lead += points * (count(color, role) - count(opposite(color), role))
  }
  return { captured, lead }
}

/** The taken-pieces line under `color`'s name. Fixed names and numbers only, so safe as HTML. */
export function takenHtml(board: Board, color: Color) {
  const { captured, lead } = material(board, color)
  if (!captured.length && lead <= 0) return '' // the line folds away, which centers the name
  const enemy = opposite(color)
  // The board's own piece art; chessground styles it inside `.cg-wrap`.
  const pieces = captured.map((r) => `<piece class="${r} ${enemy}"></piece>`).join('')
  return `<span class="taken cg-wrap">${pieces}</span>${lead > 0 ? `+${lead}` : ''}`
}
