// Personalities. Maia says how likely a person is to play each move; a style leans those
// odds one way. It only ever chooses among moves people really consider, so a style changes
// taste, not the rules of sense. The weights are ours, checked against Stockfish: at one
// rating, Focused gives away least per move, Trickster most, and Attacker gives the most checks.
import { Chess, castlingSide, normalizeMove } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { parseUci, squareFile, squareRank } from 'chessops/util'
import type { NormalMove, Square } from 'chessops/types'
import type { HumanMove } from './bot'
import { considered, sample } from './encode'

export const STYLES = {
  Human: 'Plays like a typical person.',
  Attacker: 'Goes straight for your king.',
  Solid: 'Castles early and trades pieces.',
  Trickster: 'Odd moves, and more slips.',
  Focused: 'Plays above its rating.',
} as const
export type Style = keyof typeof STYLES

export const isStyle = (name: unknown): name is Style => typeof name === 'string' && Object.hasOwn(STYLES, name)

/** A Trickster also plays moves this rare. */
const ODD = 0.02
/** Over 1 favors the likeliest moves, under 1 evens them out. */
const SHARPNESS: Record<Style, number> = { Human: 1, Attacker: 1, Solid: 1.3, Trickster: 0.55, Focused: 2 }
const VALUE = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 }

const distance = (a: Square, b: Square) =>
  Math.max(Math.abs(squareFile(a) - squareFile(b)), Math.abs(squareRank(a) - squareRank(b)))

/** How much a style likes a move: 0 is neutral, and each point makes it about 2.7 times likelier. */
export function taste(pos: Chess, uci: string, style: Style): number {
  if (style !== 'Attacker' && style !== 'Solid') return 0
  const move = normalizeMove(pos, parseUci(uci)!) as NormalMove
  const role = pos.board.getRole(move.from)!
  const castles = castlingSide(pos, move)
  const taken = castles ? undefined : pos.board.getRole(move.to)
  const next = pos.clone()
  next.play(move)
  const theirKing = pos.board.kingOf(pos.turn === 'white' ? 'black' : 'white')!
  const myKing = pos.board.kingOf(pos.turn)!
  // Like for like, or taking something bigger than what is risked.
  const trade = taken && role !== 'king' && VALUE[taken] >= VALUE[role]
  let score = 0

  if (style === 'Attacker') {
    if (taken === 'queen' && role === 'queen') return -1.2 // keep the queens on, even if it is check
    if (next.isCheck()) score += 0.9
    if (taken) score += 0.3
    if (!castles && role !== 'king' && role !== 'pawn') {
      const closer = distance(move.from, theirKing) - distance(move.to, theirKing)
      score += 0.25 * Math.max(-2, Math.min(2, closer))
      if (distance(move.to, theirKing) <= 2) score += 0.4
    }
    // Pawns run at the king's side of the board, once there is something to run at.
    if (role === 'pawn' && pos.fullmoves > 8 && Math.abs(squareFile(move.from) - squareFile(theirKing)) <= 1) score += 0.6
    // Sacrifices are welcome, but a check is no reason to give the queen away.
    if (role === 'queen' && !trade) {
      const takers = [...next.kingAttackers(move.to, next.turn, next.board.occupied)]
      const guarded = next.kingAttackers(move.to, pos.turn, next.board.occupied).nonEmpty()
      if (takers.some((square) => !guarded || next.board.getRole(square) !== 'king')) score = Math.min(0, score)
    }
  } else {
    if (castles) score += 1.2
    if (trade) score += 0.6
    if (role === 'king' && !castles && !taken && pos.board.queen.size()) score -= 0.5
    if (role === 'pawn' && pos.fullmoves > 5 && distance(move.from, myKing) <= 1) score -= 0.6
    // Not onto a square where it can simply be taken.
    const exposed = next.kingAttackers(move.to, next.turn, next.board.occupied).nonEmpty()
    if (exposed && !taken) score -= 0.5
  }
  return score
}

/** The odds as that style sees them. They still add up to 1. */
export function restyle(fen: string, probabilities: Record<string, number>, style: Style): Record<string, number> {
  if (style === 'Human') return probabilities
  const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap()
  const pool = considered(probabilities, style === 'Trickster' ? ODD : undefined)
  const weights = pool.map(([uci, p]) => p ** SHARPNESS[style] * Math.exp(taste(pos, uci, style)))
  const total = weights.reduce((a, b) => a + b, 0)
  const styled = Object.fromEntries(Object.keys(probabilities).map((uci) => [uci, 0]))
  pool.forEach(([uci], i) => (styled[uci] = weights[i] / total))
  return styled
}

/** The bot's move, chosen again to suit the style. */
export function inStyle(fen: string, move: HumanMove, style: Style = 'Human'): HumanMove {
  if (style === 'Human') return move
  const probabilities = restyle(fen, move.probabilities, style)
  return { ...move, uci: sample(probabilities), probabilities }
}
