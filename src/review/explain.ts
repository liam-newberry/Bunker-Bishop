// Plain reasons for a move, using only what was actually worked out.
import { Chess, normalizeMove } from 'chessops/chess'
import { makeFen, parseFen } from 'chessops/fen'
import { makeSanAndPlay } from 'chessops/san'
import { opposite, parseUci } from 'chessops/util'
import type { NormalMove } from 'chessops/types'
import { balance, exchange } from './classify'
import type { Evaluation } from './engine'
import { gain, motif, walk, type Kind } from './motifs'
import { purpose } from './quiet'

const position = (fen: string) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap()

/** Engine moves written the normal way. Stops at the first move that doesn't fit. */
export function lineSan(fen: string, ucis: string[], limit = 6): string[] {
  const pos = position(fen)
  const out: string[] = []
  for (const uci of ucis.slice(0, limit)) {
    const parsed = parseUci(uci)
    if (!parsed || !('from' in parsed)) break
    const move = normalizeMove(pos, parsed) as NormalMove
    if (!pos.isLegal(move)) break
    out.push(makeSanAndPlay(pos, move))
  }
  return out
}

const lineOf = (e: Evaluation) => (e.pv?.length ? e.pv : e.best ? [e.best] : [])
const mates = (e: Evaluation) => (e.mate !== undefined && e.mate > 0 ? e.mate : undefined)

/** What the first move of a line does, to follow "it". A forced mate counts even past the end of the line. */
function idea(fen: string, line: string[], mate?: number, last?: string): string {
  const found = motif(position(fen), line)
  if (found?.kind === 'mate' || (found && !mate)) return found.text
  if (mate) return mate === 1 ? 'is checkmate' : `forces mate in ${mate}`
  return purpose(fen, line, last)
}

/** What went wrong with a move: what it let in, what it passed up, or neither that we can name. */
export interface Cause { how: 'allowed' | 'missed' | 'quiet'; kind?: Kind }

function blame(fen: string, played: string, before: Evaluation, after: Evaluation) {
  const pos = position(fen)
  const [step] = walk(pos, [played], 1)
  if (!step) return
  const nextFen = makeFen(step.after.toSetup())
  // `after` is scored for the opponent.
  if (mates(after)) return { how: 'allowed' as const, kind: 'mate' as const, text: idea(nextFen, lineOf(after), mates(after)), nextFen }
  if (mates(before) && before.best !== played && !step.after.isCheckmate()) return { how: 'missed' as const, kind: 'mate' as const, text: idea(fen, lineOf(before), mates(before)), nextFen }
  const punished = after.best ? motif(step.after, lineOf(after)) : undefined
  // Only blame this move for what it gave away: not for taking something and having it taken back.
  const took = step.taken ? balance(step.after, pos.turn) - balance(pos, pos.turn) : 0
  if (punished && punished.won - took >= 1) return { how: 'allowed' as const, kind: punished.kind, text: punished.text, nextFen }
  const missed = before.best !== played ? motif(pos, lineOf(before)) : undefined
  if (missed) return { how: 'missed' as const, kind: missed.kind, text: missed.text, nextFen }
  return { how: 'quiet' as const, text: before.best !== played ? idea(fen, lineOf(before)) : '', nextFen }
}

export function cause(fen: string, played: string, before: Evaluation, after: Evaluation): Cause {
  const found = blame(fen, played, before, after)
  return found?.how === 'quiet' || !found ? { how: 'quiet' } : { how: found.how, kind: found.kind }
}

/** Why the move `played` from `fen` was worse than the engine's choice. */
export function explain(fen: string, played: string, before: Evaluation, after: Evaluation): string {
  const found = blame(fen, played, before, after)
  if (!found) return ''
  const better = before.best !== played ? lineSan(fen, [before.best])[0] : undefined
  if (found.how === 'allowed') {
    const reply = lineSan(found.nextFen, [after.best])[0]
    if (reply) return `This allows ${reply}, which ${found.text}.${better ? ` ${better} was stronger.` : ''}`
  }
  if (!better) return ''
  if (found.how === 'missed' && found.kind === 'mate') return `You had a forced mate: ${better} ${found.text === 'is checkmate' ? 'was checkmate' : found.text}.`
  const said = found.text ? `${better} was stronger: it ${found.text}.` : `${better} was stronger.`
  return `${said} ${found.how === 'quiet' ? consequence(fen, found.nextFen, before, after) : ''}`.trim()
}

/** Reasons a player can see on the board. The others, like getting ready for a move, say little about a mistake. */
const PLAIN = /^(attacks|threatens|takes the|pushes a pawn|puts the rook)/

/** What a costly quiet move led to: the answer, if it does something plain, or else who is better now. */
function consequence(fen: string, nextFen: string, before: Evaluation, after: Evaluation): string {
  const [was, now] = [-before.cp, after.cp] // for the other side
  if (now - was < 80) return ''
  const reply = after.best && lineSan(nextFen, [after.best])[0]
  const does = reply && purpose(nextFen, lineOf(after))
  if (does && PLAIN.test(does)) return `The best answer is ${reply}, which ${does}.`
  const them = position(fen).turn === 'white' ? 'Black' : 'White'
  if (now >= 300 && was < 300) return `Now ${them} is winning.`
  if (now >= 120 && was < 120) return `Now ${them} is clearly better.`
  if (was <= -150 && Math.abs(now) < 60) return 'A clear advantage is gone.'
  return ''
}

/** What a sound move does, as a sentence, or nothing. `last` is the square the other side just captured on. */
export function praise(fen: string, played: string, after: Evaluation, last?: string): string {
  const text = idea(fen, [played, ...lineOf(after)], after.mate !== undefined && after.mate < 0 ? 1 - after.mate : undefined, last)
  return text && `It ${text}.`
}

/** A sacrifice in words: what is given, and what it is for. */
export function sacrifice(fen: string, played: string, after: Evaluation): string {
  const pos = position(fen)
  const me = pos.turn
  const reply = lineOf(after)
  const steps = walk(pos, [played, ...reply])
  const [first, answer] = steps
  if (!first) return ''
  // The dearest piece they can take: the one that moved, or another left behind.
  let offer: { role: string; points: number } | undefined
  for (const square of first.after.board[me]) {
    const points = exchange(first.after, square)
    const role = first.after.board.getRole(square)!
    if (role !== 'king' && points > (offer?.points ?? 0)) offer = { role, points }
  }
  const taken = answer?.taken && !['pawn', first.taken?.role].includes(answer.taken.role)
  if (!offer && !taken) return ''
  const given = taken ? answer.taken!.role : offer!.role
  const start = taken ? `You give up the ${given}` : `You leave the ${given} to be taken, but taking it is not the best reply`
  if (after.mate !== undefined && after.mate <= 0) return `${start}${taken ? ' to force' : ': you have a forced'} mate in ${1 - after.mate}.`
  const end = steps[steps.length - 1].after
  const net = gain(pos, steps, me)
  if (net >= 1) return `${start}${taken ? ' and win back even more' : ''}.`
  const pawns = steps.filter((s, i) => i % 2 === 0 && s.taken?.role === 'pawn').length
  const them = opposite(me)
  const castled = pos.castles.castlingRights.intersect(pos.board[them]).nonEmpty() && end.castles.castlingRights.intersect(end.board[them]).isEmpty()
  const king = end.board.kingOf(them)! & 7
  const stuck = castled && king >= 2 && king <= 5
  const gets = [pawns ? `${pawns === 1 ? 'a pawn' : `${pawns} pawns`}` : '', stuck ? 'a king that can no longer castle' : 'the better position'].filter(Boolean).join(' and ')
  const also = motif(pos, [played, ...reply])
  return taken ? `${start} for ${gets}.` : `${start}.${also ? ` It ${also.text}.` : ''}`
}
