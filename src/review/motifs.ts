// What a move does, in chess terms: forks, pins, sacrifices and so on. No engine, no DOM.
// An idea is named only if the engine's line shows it paying off, so nothing here is a guess.
import { attacks, between, ray } from 'chessops/attacks'
import { normalizeMove, type Chess } from 'chessops/chess'
import { makeSan } from 'chessops/san'
import { makeSquare, opposite, parseUci } from 'chessops/util'
import type { Color, NormalMove, Role, Square } from 'chessops/types'
import { balance, exchange } from './classify'

const VALUE: Record<Role, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 100 }
const LINES: Role[] = ['bishop', 'rook', 'queen']

export type Kind =
  | 'mate' | 'promotion' | 'hanging' | 'trade' | 'fork' | 'skewer' | 'discovered' | 'doubleCheck'
  | 'trapped' | 'defender' | 'pin' | 'pinned' | 'later'

export interface Piece { role: Role; square: Square }

export interface Motif {
  kind: Kind
  text: string // what the move does, to follow "it": "forks the king and the rook on a8"
  won: number // points of material it wins; 0 for mates and quiet pins
}

interface Step { move: NormalMove; role: Role; taken?: Piece; after: Chess }

/** Plays the line for as long as it makes sense. */
export function walk(pos: Chess, line: string[], limit = 8): Step[] {
  const steps: Step[] = []
  let now = pos
  for (const uci of line.slice(0, limit)) {
    const parsed = parseUci(uci)
    if (!parsed || !('from' in parsed)) break
    const move = normalizeMove(now, parsed) as NormalMove
    if (!now.isLegal(move)) break
    const role = now.board.getRole(move.from)!
    const victim = now.board.get(move.to)
    const passing = role === 'pawn' && move.to === now.epSquare
    const taken = passing ? { role: 'pawn' as const, square: move.to } : victim && victim.color !== now.turn ? { role: victim.role, square: move.to } : undefined
    const after = now.clone()
    after.play(move)
    steps.push({ move, role, taken, after })
    now = after
  }
  return steps
}

/** Points `me` is up at the end of the line, less whatever can be taken straight back. */
export function gain(pos: Chess, steps: Step[], me: Color): number {
  const last = steps[steps.length - 1]
  if (!last) return 0
  const loose = last.after.turn === me ? 0 : exchange(last.after, last.move.to)
  return balance(last.after, me) - balance(pos, me) - loose
}

/** The same board with `color` to move, as if the other side passed. */
export function toMove(pos: Chess, color: Color) {
  const next = pos.clone()
  next.turn = color
  next.epSquare = undefined
  return next
}

const name = (p: Piece) => (p.role === 'king' ? 'the king' : `the ${p.role} on ${makeSquare(p.square)}`)
const both = ([a, b]: Piece[]) =>
  a.role === b.role ? `the ${a.role}s on ${makeSquare(a.square)} and ${makeSquare(b.square)}` : `${name(a)} and ${name(b)}`
/** "forks the king" as "forking the king". */
const going = (text: string) => text.replace(/^(\w+?)s\b/, '$1ing').replace(/^giveing/, 'giving').replace(/^(pin|hit)ing/, (_, verb) => `${verb}${verb.at(-1)}ing`)

/** Enemy pieces that the piece on `square` could win something from. */
function targets(pos: Chess, square: Square): Piece[] {
  const piece = pos.board.get(square)
  if (!piece) return []
  const mine = toMove(pos, piece.color)
  const found: Piece[] = []
  for (const to of attacks(piece, square, pos.board.occupied).intersect(pos.board[opposite(piece.color)])) {
    const role = pos.board.getRole(to)!
    if (role === 'king' || (mine.dests(square).has(to) && (VALUE[role] > VALUE[piece.role] || exchange(mine, to) >= Math.min(3, VALUE[role]))))
      found.push({ role, square: to })
  }
  return found.sort((a, b) => VALUE[b.role] - VALUE[a.role])
}

export interface Pin { by: Square; front: Piece; back: Piece }

/** Enemy pieces standing in line between one of `me`'s long-range pieces and something dearer (or, for a skewer, cheaper). */
function lined(pos: Chess, me: Color): Pin[] {
  const { board } = pos
  const found: Pin[] = []
  for (const by of board[me]) {
    const piece = board.get(by)!
    if (!LINES.includes(piece.role)) continue
    for (const at of attacks(piece, by, board.occupied).intersect(board[opposite(me)])) {
      const behind = [...attacks(piece, by, board.occupied.without(at)).intersect(ray(by, at))]
        .find((s) => between(by, s).has(at) && board.occupied.has(s))
      if (behind === undefined || board.getColor(behind) === me) continue
      found.push({ by, front: { role: board.getRole(at)!, square: at }, back: { role: board.getRole(behind)!, square: behind } })
    }
  }
  return found
}

/** Pins that matter: the piece in front can't leave without losing something dearer behind it. */
export const pins = (pos: Chess, me: Color) =>
  lined(pos, me).filter(({ by, front, back }) =>
    front.role !== 'pawn' && VALUE[back.role] > VALUE[front.role] && (back.role === 'king' || VALUE[back.role] > VALUE[pos.board.getRole(by)!]))

/** Nowhere to go: attacked, and every move it has still loses it. */
function trapped(pos: Chess, target: Piece): boolean {
  if (VALUE[target.role] < 3 || target.role === 'king') return false
  const owner = pos.board.getColor(target.square)!
  if (exchange(toMove(pos, opposite(owner)), target.square) < 2) return false
  const theirs = toMove(pos, owner)
  for (const to of theirs.dests(target.square)) {
    const taken = theirs.board.getRole(to)
    const next = theirs.clone()
    next.play({ from: target.square, to })
    if (exchange(next, to) - (taken ? VALUE[taken] : 0) < 2) return false
  }
  return true
}

const backRank = (pos: Chess) => {
  const king = pos.board.kingOf(pos.turn)!
  const home = pos.turn === 'white' ? 0 : 7
  const step = pos.turn === 'white' ? 8 : -8
  return king >> 3 === home && pos.board.getRole(king + step) === 'pawn' && pos.board.getColor(king + step) === pos.turn &&
    [...pos.ctx().checkers].some((s) => s >> 3 === home && ['rook', 'queen'].includes(pos.board.getRole(s)!))
}

/** The idea behind the first move of `line`, best play for both sides, if it has one that pays off. */
export function motif(pos: Chess, line: string[]): Motif | undefined {
  const me = pos.turn
  const steps = walk(pos, line)
  const first = steps[0]
  if (!first) return
  const mate = steps.findIndex((s, i) => i % 2 === 0 && s.after.isCheckmate())
  if (mate >= 0) {
    const n = mate / 2 + 1
    const how = backRank(steps[mate].after) ? ' on the back rank' : ''
    return { kind: 'mate', won: 0, text: n === 1 ? `is checkmate${how}` : `forces mate${how} in ${n}` }
  }
  const won = gain(pos, steps, me)
  const said = (kind: Kind, text: string): Motif => ({ kind, text, won })
  if (first.move.promotion && won >= 2) return said('promotion', `turns the pawn into a ${first.move.promotion}`)
  if (won < 1) return

  // Something taken at once, and kept.
  const now = first.taken ? VALUE[first.taken.role] - exchange(first.after, first.move.to) : 0
  if (first.taken && now >= Math.min(2, VALUE[first.taken.role]) && (now >= 3 || now >= won - 1)) {
    const guard = pinnedGuard(pos, first)
    if (guard && first.taken.role !== 'pawn') return said('pinned', `wins ${name(first.taken)}, because ${name(guard)} is pinned`)
    if (now >= VALUE[first.taken.role]) return said('hanging', `wins ${name(first.taken)}`)
    if (VALUE[first.taken.role] > VALUE[first.role]) return said('trade', `wins a ${first.taken.role} for a ${first.role}`)
  }

  // Otherwise: the first thing taken later in the line, and by whom.
  const later = steps.findIndex((s, i) => i > 0 && i % 2 === 0 && s.taken && (VALUE[s.taken.role] >= 2 || (won < 3 && i === 2)))
  const crown = steps.findIndex((s, i) => i > 0 && i % 2 === 0 && s.move.promotion)
  if (crown > 0 && (later < 0 || crown <= later)) return said('promotion', 'clears the way for a new queen')
  if (later < 0) return
  const prize = steps[later].taken!
  const hunter = steps[later].move.from
  // Castling is written as the king taking its own rook, so look up where the king landed.
  const at = first.role === 'king' ? first.after.board.kingOf(me)! : first.move.to
  const board = first.after.board
  const stood = board.getColor(prize.square) === opposite(me) && board.getRole(prize.square) === prize.role // there all along
  const soon = later === 2

  if (soon && hunter === at) {
    const others = targets(first.after, at).filter((t) => t.square !== prize.square)
    if (stood && others.length && attacks(board.get(at)!, at, board.occupied).has(prize.square)) {
      const pair = [prize, ...others].sort((a, b) => VALUE[b.role] - VALUE[a.role])
      const shown = pair.slice(0, 2).some((t) => t.square === prize.square) ? pair : [pair[0], prize]
      return said('fork', `forks ${both(shown)}`)
    }
    const behind = lined(first.after, me).find((l) => l.by === at && l.back.square === prize.square && VALUE[l.front.role] >= VALUE[l.back.role])
    if (behind && stood) return said('skewer', `hits ${name(behind.front)}, and wins ${name(prize)} behind it`)
  }
  // A long-range piece whose view this move opened.
  if (soon && hunter !== at && stood) {
    const slider = board.get(hunter)
    if (slider?.color === me && LINES.includes(slider.role) && between(hunter, prize.square).has(first.move.from))
      return said('discovered', `uncovers an attack on ${name(prize)} from the ${slider.role}`)
  }
  // A pin that wins the pinned piece, whether it stays or takes its attacker.
  const had = pins(pos, me)
  const pin = soon ? pins(first.after, me).find((p) => p.front.role === prize.role && (p.by === at || p.front.square === prize.square) && !had.some((h) => h.front.square === p.front.square && h.by === p.by)) : undefined
  if (pin) return said('pin', `pins ${name(pin.front)} to ${name(pin.back)}`)
  const checkers = first.after.ctx().checkers
  if (checkers.size() > 1) return said('doubleCheck', 'gives check with two pieces at once')
  if (checkers.nonEmpty() && !checkers.has(at) && soon) return said('discovered', `gives a discovered check, and wins ${name(prize)}`)
  if (stood && prize.role !== 'pawn') {
    if (attacks(board.get(at)!, at, board.occupied).has(prize.square) || hunter === at) {
      if (checkers.isEmpty() && trapped(first.after, prize)) return said('trapped', `traps ${name(prize)}`)
    }
    if (first.taken && exchange(toMove(pos, me), prize.square) < exchange(toMove(first.after, me), prize.square) &&
        attacks({ role: first.taken.role, color: opposite(me) }, first.taken.square, pos.board.occupied).has(prize.square))
      return said('defender', `takes the ${first.taken.role} that guards ${name(prize)}`)
    const old = had.find((p) => p.front.square === prize.square)
    if (old && soon) return said('pinned', `attacks ${name(prize)}, which is pinned to ${name(old.back)}`)
  }
  // A first move that makes a fork or the like possible: name that one.
  if (steps.length > 2) {
    const next = motif(steps[1].after, line.slice(2))
    if (next && ['fork', 'skewer', 'discovered', 'doubleCheck', 'pin'].includes(next.kind))
      return said('later', `sets up ${makeSan(steps[1].after, steps[2].move)}, ${going(next.text)}`)
  }
  const swap = first.taken && steps[1].taken?.square === at && VALUE[first.taken.role] === VALUE[first.role] ? `trades ${first.role}s and ` : ''
  // Only claim the piece if the line really comes out about that much ahead.
  if (won < VALUE[prize.role] - 1) return said('later', `${swap}wins material${soon ? '' : ' in a few moves'}`)
  if (!stood && prize.role === 'pawn') return
  if (!stood) return said('later', `${swap}wins a ${prize.role}${soon ? '' : ' in a few moves'}`)
  if (soon && hunter === at && prize.role !== 'pawn') return said('later', `attacks ${name(prize)}, which can't be saved`)
  return said('later', `${swap}wins ${name(prize)}${soon ? '' : ' in a few moves'}`)
}

/** An enemy piece that guards the landing square but may not take back, being pinned to its king. */
function pinnedGuard(pos: Chess, { move, after }: Step): Piece | undefined {
  const them = opposite(pos.turn)
  for (const s of after.board[them]) {
    const piece = after.board.get(s)!
    if (piece.role === 'king' || !attacks(piece, s, after.board.occupied).has(move.to) || after.dests(s).has(move.to)) continue
    if (after.ctx().blockers.has(s)) return { role: piece.role, square: s }
  }
}
