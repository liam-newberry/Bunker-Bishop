// Board-to-model code for Maia-3, ported from CSSLab/maia-platform-frontend
// (src/lib/engine/tensor.ts, commit 6f89d201, GPL-3.0). Moves are numbered as in
// CSSLab/maia3: from * 64 + to, then the 8 * 8 * 4 promotions.
import { Chess, castlingSide } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { kingCastlesTo, makeUci } from 'chessops/util'

const ROLES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'] as const
const PROMOTIONS = ['queen', 'rook', 'bishop', 'knight'] as const
export const MOVE_COUNT = 4096 + 8 * 8 * 4
/**
 * Moves people pick less often than this are not played. One rare move is human, but a whole game of
 * chances to play one adds up to odd play. Measured on 3,900 positions from real games: with this
 * the bot gives away as much per move as people do, and with 0.01 it gave away more.
 */
const MIN_PROBABILITY = 0.05

export interface Encoded {
  tokens: Float32Array // 64 squares x 12 piece kinds
  moves: { uci: string; index: number }[] // every legal move
}

/** The model always sees the side to move as white, so black is flipped. */
export function encode(fen: string): Encoded {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap()
  const flip = pos.turn === 'black' ? 56 : 0 // square ^ 56 mirrors the rank

  const tokens = new Float32Array(64 * 12)
  for (const [square, piece] of pos.board) {
    const kind = ROLES.indexOf(piece.role) + (piece.color === pos.turn ? 0 : 6)
    tokens[(square ^ flip) * 12 + kind] = 1
  }

  const moves: Encoded['moves'] = []
  for (const [from, dests] of pos.allDests()) {
    for (const dest of dests) {
      // chessops writes castling as king-takes-rook; Maia expects e1g1.
      const side = castlingSide(pos, { from, to: dest })
      const to = side ? kingCastlesTo(pos.turn, side) : dest
      const lastRank = to >> 3 === 0 || to >> 3 === 7
      if (pos.board.getRole(from) === 'pawn' && lastRank) {
        PROMOTIONS.forEach((promotion, p) => {
          const index = 4096 + ((from & 7) * 8 + (to & 7)) * 4 + p
          moves.push({ uci: makeUci({ from, to, promotion }), index })
        })
      } else {
        moves.push({ uci: makeUci({ from, to }), index: (from ^ flip) * 64 + (to ^ flip) })
      }
    }
  }
  return { tokens, moves }
}

/** Softmax over the legal moves only. */
export function decode(logits: ArrayLike<number>, moves: Encoded['moves']): Record<string, number> {
  const top = Math.max(...moves.map((m) => logits[m.index]))
  const weights = moves.map((m) => Math.exp(logits[m.index] - top))
  const total = weights.reduce((a, b) => a + b, 0)
  return Object.fromEntries(moves.map((m, i) => [m.uci, weights[i] / total]))
}

/** The moves worth considering. In a wide-open position even the best ones can be rare. */
export function considered(probabilities: Record<string, number>, least = MIN_PROBABILITY) {
  const all = Object.entries(probabilities)
  const cut = Math.min(least, Math.max(...all.map(([, p]) => p)) / 2)
  return all.filter(([, p]) => p >= cut)
}

/** Picks a move about as often as a human of that rating would. */
export function sample(probabilities: Record<string, number>, random = Math.random()): string {
  const pool = considered(probabilities)
  let left = random * pool.reduce((sum, [, p]) => sum + p, 0)
  for (const [uci, p] of pool) {
    left -= p
    if (left < 0) return uci
  }
  return pool[pool.length - 1][0]
}
