// The labels on reviewed moves. Our own rules, on top of Lichess's win chances.
import { Chess, normalizeMove } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { SquareSet } from 'chessops/squareSet'
import { parseUci } from 'chessops/util'
import type { Color, NormalMove, Role, Square } from 'chessops/types'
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

/** Points of material `color` has beyond the other side (pawn = 1, king not counted). */
export function balance(pos: Chess, color: Color): number {
  let total = 0
  for (const side of ['white', 'black'] as const)
    for (const square of pos.board[side]) {
      const role = pos.board.getRole(square)!
      if (role !== 'king') total += side === color ? VALUE[role] : -VALUE[role]
    }
  return total
}

/** The most the other side can win at once, by taking one of `color`'s pieces, if it were their move. */
function loose(pos: Chess, color: Color): number {
  let most = 0
  for (const square of pos.board[color]) if (pos.board.getRole(square) !== 'king') most = Math.max(most, exchange(pos, square))
  return most
}

/**
 * Plays the move and the engine's line (`line`: the opponent's best reply first), noting the
 * material score where both sides have had their say: after each reply and answer.
 */
function playOut(pos: Chess, move: NormalMove, line: string[]) {
  const mover = pos.turn
  const start = balance(pos, mover)
  const play = pos.clone()
  play.play(move)
  const deficits: number[] = []
  let mated = false
  for (let i = 0; i + 1 < Math.min(line.length, 8); i += 2) {
    for (const uci of line.slice(i, i + 2)) {
      const parsed = parseUci(uci)
      if (!parsed || !('from' in parsed)) return { deficits, mated, failed: true }
      const next = normalizeMove(play, parsed) as NormalMove
      if (!play.isLegal(next)) return { deficits, mated, failed: true }
      play.play(next)
      if (play.isEnd()) break
    }
    // Mated or stalemated on their own move: the plan failed, nothing to measure.
    if (play.isEnd() && !(play.isCheckmate() && play.turn !== mover)) return { deficits, mated, failed: true }
    deficits.push(start - balance(play, mover))
    if (play.isEnd()) {
      mated = true
      break
    }
  }
  return { deficits, mated, failed: false }
}

/** The line ended with the mover well ahead in material, so whatever was offered came back. */
function recovered({ deficits, mated }: ReturnType<typeof playOut>) {
  return !mated && (deficits[deficits.length - 1] ?? 0) <= -2
}

/**
 * Material the move puts up for grabs: what it gives away at once, plus the most the opponent
 * could take straight afterwards. The opponent may not be able to take it safely; that is the point.
 * Not counted when the engine's line wins it all back.
 */
export function offered(pos: Chess, move: NormalMove, line: string[] = []): number {
  const mover = pos.turn
  const play = pos.clone()
  play.play(move)
  // If they took it and the line wins it all back, it was a combination. A declined offer stands.
  const result = line.length >= 2 ? playOut(pos, move, line) : undefined
  if (result && !result.failed && (result.deficits[0] ?? 0) >= 2 && recovered(result)) return 0
  return Math.max(0, balance(pos, mover) - balance(play, mover) + loose(play, mover))
}

/** What each of `color`'s pieces would lose if the other side were to move. */
function exposure(pos: Chess, color: Color): Map<Square, number> {
  const them = pos.clone()
  them.turn = color === 'white' ? 'black' : 'white'
  them.epSquare = undefined
  const found = new Map<Square, number>()
  for (const square of pos.board[color]) if (pos.board.getRole(square) !== 'king') found.set(square, exchange(them, square))
  return found
}

/** Like `offered`, but only what this move newly exposes: pieces already en prise do not count. */
export function newlyOffered(pos: Chess, move: NormalMove): number {
  const mover = pos.turn
  const was = exposure(pos, mover)
  const play = pos.clone()
  play.play(move)
  let most = 0
  for (const [square, now] of exposure(play, mover)) most = Math.max(most, now - (was.get(square) ?? 0))
  return Math.max(0, balance(pos, mover) - balance(play, mover) + most)
}

/**
 * How many points of material the move gives up, judged by playing out the engine's line.
 * Only the first exchange can show it (a later sacrifice is not blamed on a quiet move), and a
 * line that ends up winning material back for good was a combination, not a sacrifice.
 */
export function sacrificed(pos: Chess, move: NormalMove, line: string[] = []): number {
  if (line.length < 2) return 0 // nothing to measure; `offered` covers what is left hanging
  const result = playOut(pos, move, line)
  const { deficits } = result
  if (result.failed && !deficits.length) return 0
  if ((deficits[0] ?? 0) < 2 || recovered(result)) return 0
  return Math.max(deficits[0], deficits[1] ?? 0, deficits[deficits.length - 1])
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
  sacrificed?: number // points of material given up along the engine's line
  offered?: number // points of material the move leaves for the taking, taken or not
  fresh?: number // the part of that which was not already hanging
  mateBefore?: number // moves to a forced mate for the mover, if there was one
  letsMate?: boolean // it lets the other side force mate, and that could be helped
  mateAfter?: number // the same after the move: positive if the mover still mates
  unverified?: boolean // might be brilliant, but the deeper look was skipped
}

/** Taking material that is simply there, or taking en passant: the obvious move however few others work. */
function obvious(m: MoveFacts): boolean {
  const { pos, move } = m
  const victim = pos.board.getRole(move.to)
  if (pos.board.getRole(move.from) === 'pawn' && move.to === pos.epSquare) return true
  if (!victim) return false
  if (victim === 'queen' && pos.board.getRole(move.from) === 'queen') return true // trading queens
  const next = pos.clone()
  next.play(move)
  return VALUE[victim] - exchange(next, move.to) >= 1
}

/**
 * A piece left hanging that the engine says not to take. It must be the best move, and either
 * newly exposed or clearly better than the alternatives (it may have been hanging all along).
 */
function poisoned(m: MoveFacts): boolean {
  return m.isBest && ((m.fresh ?? 0) >= 3 || (m.winSecond !== undefined && m.winBefore - m.winSecond >= 15)) && m.pos.board.getRole(m.move.from) !== 'king'
}

/** How many legal moves there are. A pawn reaching the end has four. */
export function choices(pos: Chess): number {
  const last = SquareSet.backranks()
  return [...pos.allDests()].reduce((n, [from, dests]) => n + dests.size() + (pos.board.pawn.has(from) ? 3 * dests.intersect(last).size() : 0), 0)
}
export const choicesAt = (fen: string) => choices(Chess.fromSetup(parseFen(fen).unwrap()).unwrap())

/** What a move is shown as: its grade, or "forced" when there was nothing else to play. */
export type Label = MoveClass | 'forced'
export const labelOf = (cls: MoveClass, fenBefore: string): Label =>
  cls === 'best' && choicesAt(fenBefore) === 1 ? 'forced' : cls

/** Hardly a choice: in check with only a few legal moves. */
function forced(pos: Chess): boolean {
  return pos.isCheck() && choices(pos) <= 3
}

export function deliversMate(pos: Chess, move: NormalMove) {
  const next = pos.clone()
  next.play(move)
  return next.isCheckmate()
}

/** Longest forced mate, in moves, that counts as missed. */
export const FAR = 5

export function classify(m: MoveFacts): MoveClass {
  if (m.inBook) return 'book'
  // The engine's own choice loses nothing by definition; a gap here is search noise.
  const drop = m.isBest ? 0 : Math.max(0, m.winBefore - m.winAfter)
  // A sound sacrifice, in a position that was not won anyway: without this move, the best
  // alternative must leave the game short of won. A forced mate that costs a piece is the exception.
  // In check, a piece that was hanging already could not be saved, so losing it is no offer.
  const doomed = m.pos.isCheck() && m.fresh !== undefined && m.fresh < 2
  const lost = doomed ? 0 : m.sacrificed ?? (isSacrifice(m.pos, m.move) ? 2 : 0)
  // A piece left hanging that the engine says not to take (a poisoned offer) counts as well.
  const gave = doomed ? 0 : Math.max(lost, m.offered ?? 0)
  const without = m.isBest ? m.winSecond : m.winBefore
  const mates = !!m.mateBefore && m.mateBefore >= 2 && m.isBest && gave >= 3 && m.winAfter >= 99 && !!m.mateAfter && m.mateAfter > 0
  // A queen or rook sacrifice is worth noticing even when the game is close to won anyway.
  const plain = without !== undefined && without < (gave >= 5 ? 92 : 80) && drop <= 3 && m.winAfter >= 45 && (lost >= 2 || (gave >= 3 && poisoned(m)))
  const mating = deliversMate(m.pos, m.move)
  if ((plain || mates) && !mating && !m.unverified) return 'brilliant'
  if (mating) return 'best' // whichever mate the engine had in mind
  // The only move that keeps the position, other than taking back.
  if (m.isBest && drop < 5 && !m.recapture && !obvious(m) && !forced(m.pos) && m.winAfter >= 40 && m.winAfter < 99 &&
      m.winSecond !== undefined && m.winSecond < 80 && m.winBefore - m.winSecond >= 10) return 'great'
  // A short forced mate let go while still winning. A long one is hard to see and costs nothing,
  // and if the win itself went with it, the rules below say how bad that was.
  if (m.mateBefore && m.mateBefore <= FAR && !m.isBest && !(m.mateAfter && m.mateAfter > 0) && m.winAfter >= 85) return 'miss'
  // The opponent slipped and this let them off, without becoming worse.
  if (drop >= 10 && m.previousDrop >= 10 && m.winBefore >= 65 && m.winAfter >= 40) return 'miss'
  // A swing between two lost, or two won, positions hardly matters.
  const loss = m.winAfter >= 85 || m.winBefore <= 10 ? 0 : drop
  if (loss >= 15) return 'blunder'
  if (loss >= 10) return 'mistake'
  if (loss >= 5) return 'inaccuracy'
  if (m.isBest) return 'best'
  // Lost already, so it costs little, but no reason for praise.
  if (m.letsMate) return 'inaccuracy'
  return drop < 2 ? 'excellent' : 'good'
}
