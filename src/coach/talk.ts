// The coach's words. Every claim comes from a check that came out true.
import { gameAccuracy } from '../review/accuracy'
import type { Color } from 'chessops/types'
import { opposite } from 'chessops/util'
import type { MoveClass, ReviewedMove } from '../types'
import type { Evaluation } from '../review/engine'
import { MIN_MOVES } from '../review/rating'
import { labelOf } from '../review/classify'
import { explain, lineSan, praise, sacrifice } from '../review/explain'
import { facts, hanging, position, threatensMate, VALUE, type Facts } from './facts'

const pick = (options: string[], turn: number) => options[turn % options.length]

const ONLY = 'It is the only legal move.'
const PRAISE: Partial<Record<MoveClass, string[]>> = {
  best: ['That’s the best move.', 'Spot on.', 'Just what I would play.'],
  excellent: ['Very nice.', 'Strong move.', 'Well played.'],
  good: ['Good move.', 'That works.', 'Solid.'],
}
const WORRY: Partial<Record<MoveClass, string[]>> = {
  inaccuracy: ['A little loose.', 'Not quite the best.'],
  mistake: ['That’s a mistake.', 'Careful, that one hurts.'],
  miss: ['You missed a chance.', 'There was more there.'],
  blunder: ['Oh no, a blunder.', 'That one is costly.'],
}
export const WEAK = Object.keys(WORRY) as MoveClass[]

/** The most telling thing the move does, if anything. */
export function reason(f: Facts): string {
  if (f.mate) return 'Checkmate!'
  if (f.promoted) return `Your pawn becomes a ${f.promoted}.`
  if (f.attacked.length > 1) return `It’s a fork: your ${f.piece} hits the ${f.attacked[0].role} and the ${f.attacked[1].role}.`
  if (f.captured && f.free) return `You took a ${f.captured} for free.`
  if (f.captured && VALUE[f.captured] > VALUE[f.piece]) return `Trading your ${f.piece} for a ${f.captured} is a good deal.`
  if (f.castle) return 'Castling tucks your king away and wakes up a rook.'
  if (f.attacked.length) return `Your ${f.piece} now threatens the ${f.attacked[0].role} on ${f.attacked[0].square}.`
  if (f.check) return 'It puts the king in check.'
  if (f.passer) return 'That pawn has no pawns left to stop it.'
  if (f.develops) return `Getting your ${f.piece} into the game early is good.`
  if (f.center) return 'Taking space in the middle is a fine idea.'
  if (f.captured) return `You took the ${f.captured}.`
  return ''
}

export interface Said {
  fen: string // before the move
  uci: string
  cls: MoveClass
  opening?: string
  before: Evaluation
  after: Evaluation
  ply: number
  yours?: boolean // false when talking about the other player
  last?: string // the square the move before captured on, if it did
}

/** A comment on one move, once it has been graded. */
export function comment({ fen, uci, cls, opening, before, after, ply, yours = true, last }: Said): string {
  const f = facts(fen, uci)
  const turn = ply >> 1
  let text: string
  const why = () => praise(fen, uci, after, last)
  // In a lost game this can cost almost nothing, but it is no move to praise.
  const allowsMate = (after.mate ?? 0) > 0 && !((before.mate ?? 0) < 0) && before.best !== uci && explain(fen, uci, before, after)
  if (f.mate) text = 'Checkmate!'
  else if (cls === 'brilliant') text = `Brilliant! ${sacrifice(fen, uci, after) || `You offer material, and it works. ${why()}`}`
  else if (cls === 'great') text = `Great find. Nothing else works as well. ${why()}`
  else if (cls === 'book') text = `A book move${opening ? `: ${opening}` : ''}. ${why()}`
  else if (WEAK.includes(cls)) text = `${pick(WORRY[cls]!, turn)} ${explain(fen, uci, before, after)}`
  else if (allowsMate) text = `Careful. ${allowsMate}`
  else if (labelOf(cls, fen) === 'forced') text = `Forced. ${ONLY}${why() === ONLY ? '' : ` ${why()}`}`
  else text = `${pick(PRAISE[cls]!, turn)} ${why()}`
  text = text.trim()
  if (yours) return text
  return text.replace(/\bYou\b/g, 'They').replace(/\byou\b/g, 'they').replace(/\bYour\b/g, 'Their').replace(/\byour\b/g, 'their')
}

/** What to watch for after the bot's move, with the player to move. */
export function headsUp(fen: string, uci: string, next: string): string {
  const f = facts(fen, uci)
  const pos = position(next)
  if (pos.isEnd()) return ''
  const you = pos.turn
  const them: Color = opposite(you)
  const parts: string[] = []
  if (f.captured) parts.push(`I took your ${f.captured}.`)
  if (pos.isCheck()) parts.push('You’re in check. Move the king, block, or take the attacker.')
  else if (threatensMate(pos, them)) parts.push('Watch out: I’m threatening checkmate!')
  const [loose] = hanging(pos, you)
  if (loose) parts.push(`Your ${loose.role} on ${loose.square} can be taken.`)
  const [prize] = hanging(pos, them)
  // Not named: finding it is the exercise. Hint tells.
  if (prize) parts.push(`One of my ${prize.role === 'pawn' ? 'pawns' : 'pieces'} is loose. Can you spot it?`)
  if (parts.length) return parts.join(' ')
  if (pos.fullmoves <= 4) return 'Fight for the middle and get your pieces out.'
  if (pos.fullmoves >= 8 && pos.castles.castlingRights.intersect(pos.board[you]).nonEmpty() && pos.fullmoves <= 16)
    return 'Think about castling to keep your king safe.'
  return 'Your turn. What do I want to do next?'
}

/** The two steps of a hint: which piece, then the move. */
export function hints(fen: string, best: string): [string, string] {
  const f = facts(fen, best)
  const from = best.slice(0, 2)
  const san = lineSan(fen, [best])[0] ?? best
  return [`Look at your ${f.piece} on ${from}.`, `Try ${san}. ${reason(f)}`.trim()]
}

/** A few words on the whole game. `side` is the player's parity, if they were in it. */
export function summary(reviewed: ReviewedMove[], side?: number): string {
  const moves = reviewed.filter((_, i) => side === undefined || i % 2 === side)
  if (!moves.length) return ''
  const own = moves.filter((m) => m.cls !== 'book').length
  const who = side === undefined ? 'Both sides' : 'You'
  if (!own) return `${who} played ${moves.length === 1 ? 'one book move' : `${moves.length} book moves`}. Too early to ${side === undefined ? 'say more' : 'assess your play'}.`
  const count = (...classes: MoveClass[]) => moves.filter((m) => classes.includes(m.cls)).length
  const accuracy = gameAccuracy(moves)
  const first =
    own < MIN_MOVES ? 'A short game, so it says little about the level.'
    : side === undefined
      ? `This game had ${accuracy >= 58 ? 'mostly strong moves' : 'plenty of ups and downs'}.`
      : `You ${accuracy >= 77 ? 'played superbly' : accuracy >= 58 ? 'played well' : accuracy >= 31 ? 'had good moments' : 'had a tough one'}.`
  const bad = count('blunder')
  const slips = count('mistake', 'miss')
  const stars = count('brilliant', 'great')
  return [
    first,
    stars ? `${stars} standout ${stars === 1 ? 'move' : 'moves'}.` : '',
    bad ? `${bad} ${bad === 1 ? 'blunder' : 'blunders'} to learn from.` : slips ? `${slips} ${slips === 1 ? 'slip' : 'slips'} to look at.` : 'No big errors.',
    stars || bad || slips ? 'Press Next key moment and we’ll go through it.' : 'Use the arrows and we’ll go through it.',
  ].filter(Boolean).join(' ')
}
