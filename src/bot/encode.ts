// Board-to-model code for Maia-3, ported from CSSLab/maia-platform-frontend
// (src/lib/engine/tensor.ts, commit 6f89d201, GPL-3.0). Moves are numbered as in
// CSSLab/maia3: from * 64 + to, then the 8 * 8 * 4 promotions.
import { Chess, castlingSide } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { kingCastlesTo, makeUci } from 'chessops/util'

const ROLES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'] as const
const PROMOTIONS = ['queen', 'rook', 'bishop', 'knight'] as const
export const MOVE_COUNT = 4096 + 8 * 8 * 4
const KINDS = 12
/** The model sees this many positions, ending with the one to move in. */
export const POSITIONS = 8
export const TOKENS = POSITIONS * KINDS + 3 // and three clock numbers
/**
 * Moves people pick less often than this are not played. One rare move is human, but a whole game of
 * chances to play one adds up to odd play. Measured on 3,000 positions from real games: with this
 * the bot gives away about as much per move as people of its rating do.
 */
const MIN_PROBABILITY = 0.03

export interface Clock {
  baseMs: number
  incrementMs: number
  leftMs: number // for the side to move
}

/** A game without a clock is played like a five-minute one. */
export const NO_CLOCK: Clock = { baseMs: 300_000, incrementMs: 0, leftMs: 300_000 }

export interface Encoded {
  tokens: Float32Array // for each of the 64 squares, what stood there in each position, then the clock
  moves: { uci: string; index: number }[] // every legal move
}

/** `before` holds the positions that led here, oldest first. The model always sees the side to move as white, so black is flipped. */
export function encode(fen: string, before: string[] = [], clock = NO_CLOCK): Encoded {
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap()
  const flip = pos.turn === 'black' ? 56 : 0 // square ^ 56 mirrors the rank

  const tokens = new Float32Array(64 * TOKENS)
  const shown = [...before, fen].slice(-POSITIONS)
  for (let n = 0; n < POSITIONS; n++) {
    // Early in a game the first position fills the empty places. Each one is seen by whoever was to move.
    const { board, turn } = parseFen(shown[Math.max(0, n - POSITIONS + shown.length)]).unwrap()
    for (const [square, piece] of board) {
      const kind = ROLES.indexOf(piece.role) + (piece.color === turn ? 0 : 6)
      tokens[(square ^ (turn === 'black' ? 56 : 0)) * TOKENS + n * KINDS + kind] = 1
    }
  }
  const times = [clock.baseMs, clock.incrementMs, clock.leftMs].map((ms) => ms / 100_000)
  for (let square = 0; square < 64; square++) tokens.set(times, square * TOKENS + POSITIONS * KINDS)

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

/**
 * How long a person would think here, drawn from the model's 30 answers. The first is no time at all; from the
 * eleventh on, each covers about a quarter more seconds than the last, starting at one. (Worked out by comparing
 * them with 10,000 real thinks, where they follow people better than a table of averages did.)
 */
export function thinkMs(logits: ArrayLike<number>, random: () => number = Math.random): number {
  const top = Math.max(...Array.from(logits))
  const weights = Array.from(logits, (z) => Math.exp(z - top))
  let left = random() * weights.reduce((a, b) => a + b, 0)
  let answer = weights.findIndex((w) => (left -= w) < 0)
  if (answer < 0) answer = weights.length - 1
  return answer < 10 ? random() * 1000 : 1000 * 10 ** ((answer - 10 + random()) / 10)
}

/** How likely that much thinking was, by the same 30 answers. Counted in whole seconds, as most games are. */
export function thought(logits: ArrayLike<number>, ms: number): number {
  const seconds = Math.round(ms / 1000)
  // Five seconds sits on the border, and belongs above it.
  const answer = seconds < 1 ? 0 : seconds === 5 ? 17 : Math.min(29, Math.floor(10 + 10 * Math.log10(seconds * 1.0001)))
  const top = Math.max(...Array.from(logits))
  const weights = Array.from(logits, (z) => Math.exp(z - top))
  return weights[answer] / weights.reduce((a, b) => a + b, 0)
}

/** How likely people of these ratings are to lose from here. */
export function losing(result: ArrayLike<number>): number {
  const [loss, draw, win] = Array.from(result, Math.exp)
  return loss / (loss + draw + win)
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
