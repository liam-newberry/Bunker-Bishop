// The labels on reviewed moves. Our own rules, on top of Lichess's win chances.
import type { Chess } from 'chessops/chess'
import type { NormalMove, Role, Square } from 'chessops/types'
import type { MoveClass } from '../types'

const VALUE: Record<Role, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 100 }

/** Material the side to move can win by capturing on `square`, trades included. */
export function exchange(pos: Chess, square: Square): number {
  const victim = pos.board.getRole(square)
  if (!victim) return 0
  let cheapest: NormalMove | undefined
  for (const [from, dests] of pos.allDests()) {
    if (!dests.has(square)) continue
    const role = pos.board.getRole(from)!
    if (cheapest && VALUE[role] >= VALUE[pos.board.getRole(cheapest.from)!]) continue
    const promotes = role === 'pawn' && (square >> 3 === 0 || square >> 3 === 7)
    cheapest = { from, to: square, ...(promotes && { promotion: 'queen' as const }) }
  }
  if (!cheapest) return 0
  const next = pos.clone()
  next.play(cheapest)
  const promotion = cheapest.promotion ? VALUE.queen - VALUE.pawn : 0
  return Math.max(0, VALUE[victim] + promotion - exchange(next, square))
}

/** True if the move leaves a piece (not a pawn) to be won for at least 2 points net. */
export function isSacrifice(pos: Chess, move: NormalMove): boolean {
  const role = pos.board.getRole(move.from)
  if (!role || role === 'pawn' || role === 'king') return false
  const taken = pos.board.getRole(move.to)
  const next = pos.clone()
  next.play(move)
  return exchange(next, move.to) - (taken ? VALUE[taken] : 0) >= 2
}

export interface MoveFacts {
  pos: Chess // before the move
  move: NormalMove
  inBook: boolean
  isBest: boolean
  winBefore: number // mover's winning chance, 0..100
  winAfter: number
  winSecond?: number // with the second-best move instead
  previousDrop: number // how much the opponent's last move gave away
  recapture: boolean
}

export function classify(m: MoveFacts): MoveClass {
  if (m.inBook) return 'book'
  const drop = Math.max(0, m.winBefore - m.winAfter)
  // A sound sacrifice, when the game wasn't already won.
  if (drop < 2 && m.winAfter >= 45 && m.winBefore < 90 && isSacrifice(m.pos, m.move)) return 'brilliant'
  // The only move that keeps the position, other than taking back.
  // Delivering a mate is just the best move.
  if (m.isBest && drop < 5 && !m.recapture && m.winAfter < 99 && m.winSecond !== undefined && m.winBefore - m.winSecond >= 10) return 'great'
  // The opponent slipped and this let them off, without becoming worse.
  if (drop >= 10 && m.previousDrop >= 10 && m.winAfter >= 40) return 'miss'
  if (drop >= 15) return 'blunder'
  if (drop >= 10) return 'mistake'
  if (drop >= 5) return 'inaccuracy'
  if (m.isBest) return 'best'
  return drop < 2 ? 'excellent' : 'good'
}
