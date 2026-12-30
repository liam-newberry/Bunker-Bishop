// A grade for each part of a game, worked out from the review. No DOM.
import { gameAccuracy } from './accuracy'
import { winPercent, type Evidenced } from './analyse'
import { moveTimes } from './times'
import type { GameRecord, MoveClass, ReviewedMove } from '../types'

export interface PhaseGrade { label: string; cls?: MoveClass; note: string } // no cls: nothing to judge

const OPENING_PLIES = 20
const POINTS: Record<string, number> = { n: 3, b: 3, r: 5, q: 9 }
const ENDGAME_POINTS = 26 // pieces left, both sides together (62 at the start)

/** True once little is left but kings, pawns and a few pieces. */
function endgame(fen: string) {
  let total = 0
  for (const ch of fen.split(' ')[0].toLowerCase()) total += POINTS[ch] ?? 0
  return total <= ENDGAME_POINTS
}
export const PHASES = ['opening', 'middlegame', 'endgame'] as const
export type Phase = (typeof PHASES)[number]

/** Which part of the game move number `i` belongs to, from the position before it. A game from a position can begin in any of them. */
export function phaseOf(fenBefore: string, i: number): Phase {
  if (fenBefore && endgame(fenBefore)) return 'endgame'
  const late = Number(fenBefore.split(' ')[5]) > OPENING_PLIES / 2
  return i < OPENING_PLIES && !late ? 'opening' : 'middlegame'
}

/** The part of the game each move belongs to. A new queen doesn't take a game back out of the endgame. */
export function phasesOf(moves: { fenBefore: string }[]): Phase[] {
  let ending = false
  return moves.map((m, i) => {
    const phase = phaseOf(m.fenBefore, i)
    ending ||= phase === 'endgame'
    return ending ? 'endgame' : phase
  })
}

const TIERS: MoveClass[] = ['great', 'best', 'good', 'inaccuracy', 'mistake', 'blunder']
/** The first grade whose limit `n` keeps within, lower being better, or the last. */
const upTo = (n: number, limits: number[]) => TIERS[limits.filter((limit) => n > limit).length]
/** The same with higher being better. */
const atLeast = (n: number, limits: number[]) => upTo(-n, limits.map((limit) => -limit))

// The limits spread real games over all six grades. Chosen on 1,820 Chess.com games and checked on as many others.
const ACCURACY = [90, 80, 68, 55, 40]
const ERRORS = [0, 0.6, 1.4, 2.4, 4] // in ten moves, a blunder counting twice
const FOUND = [0.9, 0.75, 0.6, 0.45, 0.3]
const CLOCK = [0, 0.05, 0.1, 0.17, 0.25]

const ENOUGH = 5 // moves, to judge a part of a game
const AHEAD = 70 // winning chances from here on are a clear lead: about two pawns
const BAD: MoveClass[] = ['mistake', 'miss', 'blunder']
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** `parity` is 0 when the side makes the first move of the game, else 1. */
export function phaseGrades(reviewed: Evidenced[], game: GameRecord, side: 'white' | 'black', parity: number): PhaseGrade[] {
  const sign = side === 'white' ? 1 : -1
  /** Your moves, with your winning chances before each. */
  const mine = reviewed.flatMap((move, i) => {
    if (i % 2 !== parity) return []
    return [{ move, i, win: winPercent(move.before?.cp ?? sign * (reviewed[i - 1]?.cpWhite ?? 0)) }]
  })
  const lastMove = game.moves[game.moves.length - 1]
  const won = game.result === (side === 'white' ? '1-0' : '0-1')
  const lost = game.result === (side === 'white' ? '0-1' : '1-0')

  // Openings, Middlegame, Endgame: the accuracy shown beside the grade decides it.
  const phases = phasesOf(game.moves)
  const stage = (label: string, phase: Phase, name: string): PhaseGrade => {
    const moves = mine.filter(({ i }) => phases[i] === phase).map(({ move }) => move)
    if (moves.length < ENOUGH) return { label, note: `Too few ${name} moves` }
    const accuracy = Math.round(gameAccuracy(moves))
    return { label, cls: atLeast(accuracy, ACCURACY), note: `${accuracy}% accuracy over ${moves.length} ${name} moves` }
  }

  // Tactics: positions where one move was clearly better than all others, and whether you kept what it gave.
  const chances = mine.filter(({ move, i, win }) => {
    const [now, before] = [game.moves[i], game.moves[i - 1]]
    const takesBack = !!before?.san.includes('x') && now.san.includes('x') && before.uci.slice(2, 4) === now.uci.slice(2, 4)
    const { second } = move.before ?? {}
    return win >= 50 && second !== undefined && win - winPercent(second) >= 10 && !takesBack && (move.choices ?? 2) > 1
  })
  const found = chances.filter(({ move }) => move.winDrop < 5).length
  const tactics: PhaseGrade = {
    label: 'Tactics',
    ...(chances.length > 1 && { cls: atLeast(found / chances.length, FOUND) }),
    note: chances.length ? `Found ${found} of ${plural(chances.length, 'chance')}${chances.length > 1 ? '' : ', too few to judge'}` : 'No tactical chances',
  }

  // Blunders: how often, so a long game isn't worse than a short one for being long.
  const count = (cls: MoveClass) => mine.filter(({ move }) => move.cls === cls).length
  const [blunders, mistakes] = [count('blunder'), count('mistake')]
  // One blunder is never better than good, and two never better than an inaccuracy.
  const errorTier = Math.max(TIERS.indexOf(upTo((10 * (2 * blunders + mistakes)) / Math.max(1, mine.length), ERRORS)), blunders && Math.min(blunders + 1, 3))
  const errors: PhaseGrade =
    mine.length < ENOUGH
      ? { label: 'Blunders', note: 'Too few moves' }
      : { label: 'Blunders', cls: TIERS[errorTier], note: `${plural(blunders, 'blunder')} and ${plural(mistakes, 'mistake')} in ${mine.length} moves` }

  // Conversion: what became of a clear lead.
  const ahead = mine.filter(({ win }) => win >= AHEAD)
  const slips = ahead.filter(({ move, win }) => move.winDrop >= 10 && win - move.winDrop < AHEAD).length
  const conversion: PhaseGrade =
    ahead.length < 3
      ? { label: 'Conversion', note: ahead.length ? 'Ahead too briefly to judge' : 'Never clearly ahead' }
      : lost
        ? { label: 'Conversion', cls: 'blunder', note: 'Clearly ahead, but lost' }
        : game.result === '1/2-1/2'
          ? { label: 'Conversion', cls: 'mistake', note: 'Clearly ahead, but only drew' }
          : { label: 'Conversion', cls: upTo(slips, [0, 1, 2]), note: `${won ? 'Won from ahead' : 'Ahead'}, ${slips ? `letting the lead slip ${plural(slips, 'time')}` : 'and never let it slip'}` }

  return [stage('Openings', 'opening', 'opening'), stage('Middlegame', 'middlegame', 'middlegame'), stage('Endgame', 'endgame', 'endgame'), tactics, errors, conversion, clockGrade()]

  /** Clock: too little time left, and bad moves played at once with plenty of it. */
  function clockGrade(): PhaseGrade {
    const label = 'Clock'
    const { baseMs, incrementMs } = game.timeControl
    if (!baseMs) return { label, note: 'No clock' }
    const timed = mine.filter(({ i }) => (game.moves[i]?.clockMs ?? 0) > 0) // 0: not saved
    if (timed.length < ENOUGH) return { label, note: timed.length ? 'Too few moves' : 'No clock times saved' }
    const whole = baseMs + 40 * incrementMs // what a usual game gives each side
    const low = timed.filter(({ i }) => game.moves[i].clockMs + 10 * incrementMs < whole * 0.1).length
    const times = moveTimes(game)
    const rushed = timed.filter(({ move, i }) => BAD.includes(move.cls) && (times?.[i] ?? Infinity) < whole * 0.01 && game.moves[i].clockMs > baseMs / 2).length
    // Nothing says a game was lost on time, but losing on your move with next to nothing left comes to the same.
    const out = lost && reviewed.length % 2 === parity && !lastMove?.san.endsWith('#') && game.moves[timed[timed.length - 1].i].clockMs < baseMs * 0.05
    const notes = [low && `${plural(low, 'move')} short of time`, rushed && `${plural(rushed, 'bad move')} rushed with plenty left`].filter(Boolean)
    return {
      label,
      cls: out ? 'blunder' : upTo((low + rushed) / timed.length, CLOCK),
      note: out ? 'Lost with almost no time left' : notes.join(', ') || 'Never short of time or rushed into a bad move',
    }
  }
}
