// What a calm move is for, when it wins nothing at once. Read straight off the board.
import { attacks } from 'chessops/attacks'
import type { Chess } from 'chessops/chess'
import { makeSan } from 'chessops/san'
import { makeSquare, opposite } from 'chessops/util'
import type { Color, Role, Square } from 'chessops/types'
import { exchange } from './classify'
import { facts, hanging, position, threatensMate, VALUE } from '../coach/facts'
import { toMove, walk } from './motifs'

const PIECES: Role[] = ['knight', 'bishop', 'rook', 'queen']

const legal = (pos: Chess) => [...pos.allDests()].reduce((n, [, dests]) => n + dests.size(), 0)
const middle = (s: Square) => Math.max(Math.abs((s & 7) - 3.5), Math.abs((s >> 3) - 3.5))

/** Whether `color` has no pawn (and, for `both`, the other side neither) on the file of `square`. */
function openFile(pos: Chess, square: Square, color?: Color) {
  const pawns = color ? pos.board.pieces(color, 'pawn') : pos.board.pawn
  return ![...pawns].some((p) => (p & 7) === (square & 7))
}

/**
 * What the move does, to follow "it": "protects the pawn on e4". `line` is the move and the play the
 * engine expects after it; `last` is the square the other side just took something on.
 */
export function purpose(fen: string, line: string[], last?: string): string {
  const pos = position(fen)
  const me = pos.turn
  const them = opposite(me)
  const [step] = walk(pos, line, 1)
  if (!step) return ''
  const { after, move, role } = step
  const f = facts(fen, line[0])
  if (legal(pos) === 1) return 'is the only legal move'
  if (f.mate) return 'is checkmate'
  const at = makeSquare(move.to)
  if (step.taken && last === at) return `takes back the ${step.taken.role}`
  if (f.promoted) return `turns the pawn into a ${f.promoted}`
  if (pos.isCheck()) {
    if (step.taken && pos.ctx().checkers.has(move.to)) return `takes the ${step.taken.role} that gives check`
    return role === 'king' ? 'gets the king out of check' : 'blocks the check'
  }
  if (f.attacked.length > 1) return `attacks the ${f.attacked[0].role} and the ${f.attacked[1].role} at once`
  if (threatensMate(toMove(pos, them), them) && !threatensMate(after, them)) return 'stops a checkmate threat'
  if (threatensMate(toMove(after, them), me)) return 'threatens checkmate'

  // What the other side could have taken, before and after.
  const [was, now] = [hanging(pos, me), hanging(toMove(after, me), me)]
  const danger = (list: typeof was) => list.reduce((n, p) => Math.max(n, exchange(toMove(list === was ? pos : after, them), squareOf(p.square))), 0)
  if (step.taken) {
    if (step.taken.role === role) return `trades ${role}s`
    if (VALUE[step.taken.role] === VALUE[role]) return `trades the ${role} for a ${step.taken.role}`
    return `takes the ${step.taken.role}`
  }
  if (was.length && danger(now) < danger(was)) {
    const [worst] = was.filter((p) => p.square !== makeSquare(move.from) || VALUE[p.role] >= 3).sort((a, b) => exchange(toMove(pos, them), squareOf(b.square)) - exchange(toMove(pos, them), squareOf(a.square)))
    if (worst?.square === makeSquare(move.from)) return `moves the ${role} out of danger`
    if (worst && !now.some((p) => p.square === worst.square)) return `protects the ${worst.role} on ${worst.square}`
  }
  if (f.castle) return 'tucks the king away and brings a rook into play'
  if (f.attacked.length) return f.check ? `checks the king` : `attacks the ${f.attacked[0].role} on ${f.attacked[0].square}`
  if (f.check) return 'checks the king'
  if (f.passer) return 'pushes a pawn that no other pawn can stop'
  if (f.center) return 'takes space in the middle'
  if (f.develops) return `brings the ${role} into the game`
  const heavy = pos.board.queen.isEmpty()
  if (role === 'rook') {
    if (move.to >> 3 === (me === 'white' ? 6 : 1)) return 'puts the rook deep in enemy territory'
    if ((move.from & 7) !== (move.to & 7) && openFile(after, move.to)) return 'puts the rook on an open file'
    if ((move.from & 7) !== (move.to & 7) && openFile(after, move.to, me)) return 'puts the rook on a half-open file'
  }
  if (role === 'king' && !f.castle && heavy && middle(move.to) < middle(move.from)) return 'brings the king into play'
  // The engine's own next move shows what this one was for.
  const steps = walk(pos, line, 3)
  if (steps.length === 3) {
    const [, reply, next] = steps
    const answered = next.taken?.square === reply.move.to // only an answer to their move
    if (!answered && !reply.after.isCheck() && next.move.from !== undefined) return `gets ready for ${makeSan(reply.after, next.move)}`
  }
  if (PIECES.includes(role)) {
    const reach = (p: Chess, s: Square) => attacks({ role, color: me }, s, p.board.occupied).size()
    if (reach(after, move.to) > reach(pos, move.from) + 1) return `gives the ${role} more squares`
  }
  return ''
}

const squareOf = (s: string) => (s.charCodeAt(0) - 97 + (Number(s[1]) - 1) * 8) as Square
