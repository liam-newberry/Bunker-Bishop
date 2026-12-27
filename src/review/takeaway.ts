// The one thing to take away from a game: the moment that taught the most, why, and what to practice. No DOM.
import { themeOf, TIPS, type Theme } from '../improve/lessons'
import type { ReviewedMove } from '../types'
import { gameAccuracy } from './accuracy'
import { winPercent } from './analyse'
import type { Evaluation } from './engine'
import { cause, explain, lineSan, praise, sacrifice, type Cause } from './explain'
import type { Kind } from './motifs'
import { MIN_MOVES } from './rating'

/** One of your moves, with what the review saw before it and after it. */
export interface Moment { ply: number; name: string; fen: string; uci: string; graded: ReviewedMove; before: Evaluation; after: Evaluation; last?: string }

export interface Takeaway {
  ply?: number // the move it is about
  text: string
  tip?: string
  retry?: true // it was a mistake, so it can be tried again
  puzzles?: string // the kind of puzzle that trains it
}

const BAD = ['mistake', 'miss', 'blunder']
/** Puzzles are offered only where there is a kind that fits. */
const PUZZLES: Partial<Record<Kind, string>> = {
  hanging: 'hangingPiece', trade: 'hangingPiece', fork: 'fork', skewer: 'skewer', discovered: 'discoveredAttack', doubleCheck: 'doubleCheck',
  trapped: 'trappedPiece', defender: 'capturingDefender', pin: 'pin', pinned: 'pin', promotion: 'promotion',
}
const puzzlesFor = ({ how, kind }: Cause, mate = 0) =>
  kind !== 'mate' ? kind && PUZZLES[kind] : how === 'allowed' ? 'defensiveMove' : mate === 1 ? 'mateIn1' : 'mateIn2'

/** Not every theme's tip suits a single move. */
function tipFor(found: Cause, theme: Theme, { fen, before }: Moment) {
  if (found.how === 'quiet')
    return /[x+#]/.test(lineSan(fen, [before.best])[0] ?? '')
      ? 'Before you choose a move, compare every check and every capture you have.'
      : !/[qrbn]/i.test(fen.split(' ')[0]) // only kings and pawns
      ? 'With only pawns left, bring your king forward, and count who gets a pawn home first.'
      : 'Before a quiet move, ask what they want to do next, and which piece of yours is doing the least.'
  if (found.how === 'allowed' && found.kind === 'mate') return 'Before you move, look at every check they would have, and where your king could go.'
  if (found.how === 'allowed' && found.kind === 'later') return 'Before you move, look for their best answer: every check and every capture.'
  return TIPS[theme]
}

/** `yours` are all your moves. `lost` is set if you lost, but not by checkmate, `timed` if there was a clock, and `end` is your winning chance in the last position. */
export function takeaway(yours: Moment[], { lost = false, timed = false, end = 0 } = {}): Takeaway | undefined {
  const played = yours.map((m) => m.graded)
  const own = played.filter((m) => m.cls !== 'book').length
  const well = own >= MIN_MOVES && gameAccuracy(played) >= 77 ? 'You played well. ' : ''
  if (lost && end >= 45)
    return {
      text: `${well}You lost, but not on the board: your position was still ${end >= 65 ? 'better' : 'about even'} at the end.`,
      tip: `Play on while you still have a chance${timed ? ', and keep an eye on your clock' : ''}.`,
    }

  const mistakes = yours.filter((m) => BAD.includes(m.graded.cls)).map((m) => {
    const found = cause(m.fen, m.uci, m.before, m.after)
    const vague = found.how === 'quiet' || found.kind === 'later'
    // A mistake with a clear reason teaches more than one that cost a little more.
    return { ...m, found, theme: themeOf(found), weight: m.graded.winDrop * (vague ? 0.7 : 1) }
  })
  const worst = mistakes.sort((a, b) => b.weight - a.weight)[0]
  if (worst) {
    const same = worst.found.how === 'quiet' ? 0 : mistakes.filter((m) => m.theme === worst.theme).length
    return {
      ply: worst.ply,
      text: `${worst.graded.winDrop < 30 ? well : ''}The move to learn from is ${worst.name}. ${explain(worst.fen, worst.uci, worst.before, worst.after)}`.trim(),
      tip: `${same > 1 ? `This kind of mistake came up ${same === 2 ? 'twice' : `${same} times`}. ` : ''}${tipFor(worst.found, worst.theme, worst)}`,
      retry: true,
      puzzles: puzzlesFor(worst.found, worst.before.mate),
    }
  }
  const best = yours.find((m) => m.graded.cls === 'brilliant') ?? yours.find((m) => m.graded.cls === 'great')
  if (!best) return
  const why = (best.graded.cls === 'brilliant' && sacrifice(best.fen, best.uci, best.after)) || praise(best.fen, best.uci, best.after, best.last)
  return { ply: best.ply, text: `${well}No big errors. Your best moment was ${best.name}. ${why}`.trim() }
}

/** Your winning chance in a position scored for whoever moves next. */
export const chance = ({ cp }: Evaluation, yourTurn: boolean) => winPercent(yourTurn ? cp : -cp)
