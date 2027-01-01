// What a move does, found by looking at the board. No engine, no DOM.
import { attacks } from 'chessops/attacks'
import { Chess, normalizeMove } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { makeSquare, opposite, parseUci } from 'chessops/util'
import type { Color, NormalMove, Role, Square } from 'chessops/types'
import { exchange } from '../review/classify'

export const VALUE: Record<Role, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 100 }

export const position = (fen: string) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap()

export interface Piece { role: Role; square: string }

/** The same board with `color` to move, as if the other side passed. */
function toMove(pos: Chess, color: Color) {
  const next = pos.clone()
  next.turn = color
  next.epSquare = undefined
  return next
}

/** Pieces of `color` that the other side could win material from, dearest first. */
export function hanging(pos: Chess, color: Color): Piece[] {
  const them = toMove(pos, opposite(color))
  const found: Piece[] = []
  for (const square of pos.board[color]) {
    const role = pos.board.getRole(square)!
    if (role !== 'king' && exchange(them, square) > 0) found.push({ role, square: makeSquare(square) })
  }
  return found.sort((a, b) => VALUE[b.role] - VALUE[a.role])
}

/** Whether `color` could mate at once if it were their move. */
export function threatensMate(pos: Chess, color: Color): boolean {
  if (pos.isCheck()) return false // no passing out of check
  const them = toMove(pos, color)
  for (const [from, dests] of them.allDests()) {
    const pawn = them.board.getRole(from) === 'pawn'
    for (const to of dests) {
      // A knight is the one promotion that can mate where a queen can't.
      for (const promotion of pawn && (to < 8 || to > 55) ? (['queen', 'knight'] as const) : [undefined]) {
        const next = them.clone()
        next.play({ from, to, promotion })
        if (next.isCheckmate()) return true
      }
    }
  }
  return false
}

/** Enemy pieces the piece on `square` now threatens to win. */
function targets(pos: Chess, square: Square): Piece[] {
  const piece = pos.board.get(square)!
  const mine = toMove(pos, piece.color)
  const found: Piece[] = []
  for (const to of attacks(piece, square, pos.board.occupied).intersect(pos.board[opposite(piece.color)])) {
    const role = pos.board.getRole(to)!
    // A pinned piece threatens nothing but the king.
    if (role !== 'king' && !mine.dests(square).has(to)) continue
    if (role === 'king' || VALUE[role] > VALUE[piece.role] || exchange(mine, to) === VALUE[role])
      found.push({ role, square: makeSquare(to) })
  }
  return found.sort((a, b) => VALUE[b.role] - VALUE[a.role])
}

/** A pawn with no enemy pawn ahead of it, on its file or the ones beside it. */
function passed(pos: Chess, square: Square, color: Color) {
  const file = square & 7
  const rank = square >> 3
  for (const enemy of pos.board.pieces(opposite(color), 'pawn')) {
    const ahead = color === 'white' ? enemy >> 3 > rank : enemy >> 3 < rank
    if (ahead && Math.abs((enemy & 7) - file) <= 1) return false
  }
  return true
}

export interface Facts {
  piece: Role
  to: string
  mate: boolean
  check: boolean
  castle: boolean
  promoted?: Role
  captured?: Role
  free: boolean // what was taken can't be won back
  attacked: Piece[] // what the moved piece now threatens; two or more is a fork
  develops: boolean
  center: boolean
  passer: boolean
}

export function facts(fen: string, uci: string): Facts {
  const pos = position(fen)
  const move = normalizeMove(pos, parseUci(uci)!) as NormalMove
  const color = pos.turn
  const piece = pos.board.getRole(move.from)!
  const victim = pos.board.get(move.to)
  // Castling is written as the king taking its own rook.
  const castle = piece === 'king' && victim?.color === color
  const enPassant = piece === 'pawn' && move.to === pos.epSquare
  const captured = castle ? undefined : enPassant ? 'pawn' : victim?.role
  const opening = pos.fullmoves <= 12
  const next = pos.clone()
  next.play(move)
  const safe = !castle && exchange(next, move.to) === 0
  const rank = move.to >> 3
  const to = makeSquare(move.to)
  return {
    piece,
    to,
    mate: next.isCheckmate(),
    check: next.isCheck(),
    castle,
    promoted: move.promotion,
    captured,
    free: !!captured && safe,
    attacked: safe ? targets(next, move.to) : [],
    develops: opening && (piece === 'knight' || piece === 'bishop') && move.from >> 3 === (color === 'white' ? 0 : 7),
    center: pos.fullmoves <= 8 && piece === 'pawn' && ['d4', 'e4', 'd5', 'e5'].includes(to),
    passer: piece === 'pawn' && (color === 'white' ? rank >= 4 : rank <= 3) && passed(next, move.to, color),
  }
}

/** "the king and the rook", or "two rooks". */
export const pair = ([a, b]: Piece[]) => (a.role === b.role ? `two ${a.role}s` : `the ${a.role} and the ${b.role}`)
