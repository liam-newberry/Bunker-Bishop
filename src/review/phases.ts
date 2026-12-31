// A grade for each part of a game, worked out from the review. No DOM.
import { gameAccuracy } from './accuracy'
import { winPercent, type Evidenced } from './analyse'
import { moveTimes, shortOfTime } from './times'
import { lostOnTime } from '../pgn/ending'
import type { GameRecord, MoveClass, ReviewedMove } from '../types'

export interface PhaseGrade { label: string; cls?: MoveClass; note: string } // no cls: nothing to judge

export const PHASES = ['opening', 'middlegame', 'endgame'] as const
export type Phase = (typeof PHASES)[number]

/** How mixed up the armies are in a 2 by 2 square: `white` and `black` pieces there, on ranks `y` and `y` + 1. */
function mixed(y: number, white: number, black: number) {
  switch (white * 10 + black) {
    case 1: return 1 + y
    case 2: return y < 6 ? 8 - y : 0
    case 3: case 4: return y < 7 ? 10 - y : 0
    case 10: return 9 - y
    case 11: return 5 + Math.abs(4 - y)
    case 12: return 11 - y
    case 13: return 12 - y
    case 20: return y > 2 ? y : 0
    case 21: return 3 + y
    case 22: return 7
    case 30: case 40: return y > 1 ? 2 + y : 0
    case 31: return 4 + y
    default: return 0
  }
}

/**
 * The part of the game each move belongs to. The middle game begins once pieces are developed, traded or mixed up, and
 * the endgame with six pieces left besides kings and pawns. Neither goes back, so a new queen doesn't end an endgame.
 * Rules from Lichess's Divider (scalachess, MIT): see THIRD_PARTY_LICENSES.md.
 */
export function phasesOf(moves: { fenBefore: string }[]): Phase[] {
  let phase: Phase = 'opening'
  return moves.map(({ fenBefore }) => {
    if (phase === 'endgame' || !fenBefore) return phase
    // The board from the first rank up, a character for each square.
    const ranks = fenBefore.split(' ')[0].replace(/\d/g, (n) => ' '.repeat(Number(n))).split('/').reverse()
    const pieces = ranks.join('').replace(/[^nbrq]/gi, '').length
    if (pieces <= 6) return (phase = 'endgame')
    if (phase === 'middlegame') return phase
    const count = (text: string, side: RegExp) => text.replace(side, '').length
    const [white, black] = [/[^A-Z]/g, /[^a-z]/g]
    let mix = 0
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < 7; x++) {
        const square = ranks[y].slice(x, x + 2) + ranks[y + 1].slice(x, x + 2)
        mix += mixed(y + 1, count(square, white), count(square, black))
      }
    if (pieces <= 10 || count(ranks[0], white) < 4 || count(ranks[7], black) < 4 || mix > 150) phase = 'middlegame'
    return phase
  })
}

const TIERS: MoveClass[] = ['great', 'best', 'good', 'inaccuracy', 'mistake', 'blunder']
/** The first grade whose limit `n` keeps within, lower being better, or the last. */
const upTo = (n: number, limits: number[]) => TIERS[limits.filter((limit) => n > limit).length]
/** The same with higher being better. */
const atLeast = (n: number, limits: number[]) => upTo(-n, limits.map((limit) => -limit))

// Chosen to agree with grades given by hand to up to 200 players in real games.
const ACCURACY = [94, 88, 74, 50, 15]
const ERRORS = [0, 0.5, 1.1, 1.9, 3.2] // in ten moves, a blunder counting twice
const CAPS = [0, 2, 3] // the best a part can get with no blunder, one, or more
const FOUND = [0.8, 0.7, 0.45, 0.26, 0.12] // one slip alone, 0.25, is a mistake
const GIVEN = 15 // winning chances lost in one move, to count as a chance for the opponent
const CLOCK = [0.015, 0.055, 0.12, 0.22, 0.4]

const ENOUGH = 5 // moves, to judge a part of a game
const DECISIVE = 30 // winning chances lost in one move, to judge it on fewer
const SEVERE = 40 // winning chances lost in one move, for a mistake at best
const LOST = 10 // winning chances: with no more than this all along, an endgame says little
const BEHIND = 30 // winning chances: a lead gone this far is worse than one gone back to even
// Winning chances: a clear lead is about two pawns, and a winning one nearly five.
const [EVEN, AHEAD, WINNING] = [60, 70, 85]
const BAD: MoveClass[] = ['mistake', 'miss', 'blunder']
const mates = ({ before }: Evidenced) => !!before?.mate && before.mate > 0 && before.mate <= 3
/** Some misses only make a won game longer. */
const costly = (move: Evidenced) => move.winDrop >= 10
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

  // Openings, Middlegame, Endgame: the accuracy shown beside the grade, less half of what you let go of your best
  // position there. A bad start isn't held against you, nor do your opponent's gifts count for you. Held back by blunders.
  const phases = phasesOf(game.moves)
  const stage = (label: string, phase: Phase, name: string): PhaseGrade => {
    const part = mine.filter(({ i }) => phases[i] === phase)
    const moves = part.map(({ move }) => move)
    if (moves.length < ENOUGH && !moves.some((m) => m.winDrop >= DECISIVE)) return { label, note: `Too few ${name} moves` }
    if (phase === 'endgame' && part.every(({ win }) => win < LOST)) return { label, note: 'Already lost by then' }
    const accuracy = Math.round(gameAccuracy(moves))
    const blunders = moves.filter((m) => m.cls === 'blunder').length
    const end = part[part.length - 1]
    const fall = Math.max(...part.map(({ win }) => win)) - (end.win - end.move.winDrop)
    return {
      label,
      cls: TIERS[Math.max(TIERS.indexOf(atLeast(accuracy - fall / 2, ACCURACY)), CAPS[Math.min(blunders, 2)], moves.some((m) => m.winDrop >= SEVERE) ? TIERS.indexOf('mistake') : 0)],
      note: `${accuracy}% accuracy over ${plural(moves.length, `${name} move`)}${blunders ? `, with ${plural(blunders, 'blunder')}` : ''}${fall >= 20 ? ', losing ground' : ''}`,
    }
  }

  // Tactics: the chances you had, whether you kept what each gave, and the ones you gave away.
  /** A checkmate within three moves, or one move clearly better than all others. */
  const chance = (i: number) => {
    const [move, now, last] = [reviewed[i], game.moves[i], game.moves[i - 1]]
    if (!move.before) return false
    // Taking back is no find, nor is a way out of check.
    const best = move.before.best || move.bestUci || (now.san.includes('x') ? now.uci : '')
    const takesBack = !!last?.san.includes('x') && last.uci.slice(2, 4) === best.slice(2, 4)
    const { cp, second } = move.before
    const only = !last?.san.includes('+') && winPercent(cp) >= 50 && second !== undefined && winPercent(cp) - winPercent(second) >= 10
    return (only || mates(move)) && !takesBack && (move.choices ?? 2) > 1
  }
  const chances: boolean[] = [] // whether each was found
  let given = 0
  let mating = -1 // your last move that kept a short checkmate
  for (const { move, i } of mine) {
    const kept = (i === game.moves.length - 1 && lastMove.san.endsWith('#')) || (move.after?.mate ?? 0) < 0
    const goesOn = mates(move) && mating >= 0 && mating === i - 2
    if (!chance(i)) {
      // Taking back on the way to checkmate, or letting it go.
      if (goesOn && kept) mating = i
      else if (goesOn) chances[chances.length - 1] = false
      // Judged by the loss alone: whatever the reply, a worse move can't then get a better grade.
      if (move.winDrop >= GIVEN) given++
      continue
    }
    const found = move.winDrop < 5 && (!mates(move) || kept)
    // Each move of one checkmate is the same chance.
    if (goesOn) chances.pop()
    chances.push(found)
    if (mates(move) && found) mating = i
  }
  const found = chances.filter(Boolean).length
  const seen = chances.length + given
  const tactics: PhaseGrade = {
    label: 'Tactics',
    // Half a find more in one chance more, so that one or two say less than many.
    ...(seen && { cls: atLeast((found + 0.5) / (seen + 1), FOUND) }),
    note: [chances.length && `Found ${found} of ${plural(chances.length, 'chance')}`, given && (chances.length ? `gave away ${given}` : `Gave away ${plural(given, 'chance')}`)].filter(Boolean).join(', ') || 'No tactical chances',
  }

  // Blunders: how often, so a long game isn't worse than a short one for being long.
  const count = (cls: MoveClass) => mine.filter(({ move }) => move.cls === cls).length
  const [blunders, mistakes] = [count('blunder'), count('mistake')]
  const misses = mine.filter(({ move }) => move.cls === 'miss' && costly(move)).length
  // At best good with one blunder, an inaccuracy with two and a mistake with four.
  const decisions = mine.filter(({ move }) => (move.choices ?? 2) > 1).length
  const errorTier = Math.max(TIERS.indexOf(upTo((10 * (2 * blunders + mistakes + misses)) / Math.max(1, decisions), ERRORS)), [0, 2, 3, 3, 4][Math.min(blunders, 4)])
  const errors: PhaseGrade =
    mine.length < ENOUGH
      ? { label: 'Blunders', note: 'Too few moves' }
      : { label: 'Blunders', cls: TIERS[errorTier], note: `${plural(blunders, 'blunder')}${misses ? `, ${plural(mistakes, 'mistake')} and ${plural(misses, 'costly miss', 'costly misses')}` : ` and ${plural(mistakes, 'mistake')}`} in ${mine.length} moves` }

  // Conversion: what became of a clear lead. It slipped each time the game went back to about even, however many moves that took.
  const ahead = mine.filter(({ win }) => win >= AHEAD).length
  const course = mine.flatMap(({ move, win }) => [win, win - move.winDrop])
  let [leading, slips] = [false, 0]
  let behind = 0 // slips that went on to a losing position
  let slipping = false
  for (const win of course) {
    if (win >= AHEAD) [leading, slipping] = [true, false]
    else if (leading && win <= EVEN) [leading, slipping, slips] = [false, true, slips + 1]
    if (slipping && win <= BEHIND) [slipping, behind] = [false, behind + 1]
  }
  const big = Math.max(...course) >= WINNING
  const lead = big ? 'Winning' : 'Clearly ahead'
  const kept = slips ? `letting the lead slip ${plural(slips, 'time')}${behind ? ' and falling behind' : ''}` : 'and never let it slip'
  // Losing on time with the lead still there says nothing about the moves: that is for the clock.
  const flagged = lost && lostOnTime(game) !== false && !lastMove?.san.endsWith('#') && winPercent(sign * (reviewed.at(-1)?.cpWhite ?? 0)) >= AHEAD
  const conversion: PhaseGrade = {
    label: 'Conversion',
    // A short lead is judged only if it was thrown away.
    ...(ahead < 3 && !(ahead && slips)
      ? { note: ahead ? 'Ahead too briefly to judge' : 'Never clearly ahead' }
      : flagged
        ? { cls: upTo(slips + behind, [-1, 0, 1, 2]), note: `Still ahead when the game ended, ${kept}` }
        : lost
          ? { cls: big ? 'blunder' : 'mistake', note: `${lead}, but lost` }
          : game.result === '1/2-1/2'
            ? { cls: big ? 'mistake' : 'inaccuracy', note: `${lead}, but only drew` }
            : { cls: upTo(slips + behind, [0, 1, 2, 4]), note: `${won ? 'Won from ahead' : 'Ahead'}, ${kept}` }),
  }

  return [stage('Openings', 'opening', 'opening'), stage('Middlegame', 'middlegame', 'middlegame'), stage('Endgame', 'endgame', 'endgame'), tactics, errors, conversion, clockGrade()]

  /** Clock: too little time left, and bad moves played at once with plenty of it. */
  function clockGrade(): PhaseGrade {
    const label = 'Clock'
    const { baseMs, incrementMs } = game.timeControl
    if (lost && lostOnTime(game)) return { label, cls: 'blunder', note: 'Lost on time' }
    if (!baseMs && !incrementMs) return { label, note: 'No clock' }
    const timed = mine.filter(({ i }) => (game.moves[i]?.clockMs ?? 0) > 0) // 0: not saved
    if (timed.length < ENOUGH) return { label, note: timed.length ? 'Too few moves' : 'No clock times saved' }
    const whole = baseMs + 40 * incrementMs // what a usual game gives each side
    const low = timed.filter(({ i }) => shortOfTime(game.moves[i].clockMs, game.timeControl)).length
    const times = moveTimes(game)
    const rushed = timed.filter(({ move, i }) => BAD.includes(move.cls) && costly(move) && baseMs > 0 && (times?.[i] ?? Infinity) < whole * 0.01 && game.moves[i].clockMs > baseMs / 2).length
    // Older games don't say how they ended, but losing on your move with next to nothing left comes close to the same.
    const out = lost && lostOnTime(game) === undefined && reviewed.length % 2 === parity && !lastMove?.san.endsWith('#') && game.moves[timed[timed.length - 1].i].clockMs < baseMs * 0.05
    const unused = lost && rushed ? Math.min(1, game.moves[timed[timed.length - 1].i].clockMs / baseMs) : 0
    const notes = [low && `${plural(low, 'move')} short of time`, rushed && `${plural(rushed, 'bad move')} rushed with plenty left`, unused >= 0.4 && `lost with ${Math.round(unused * 100)}% of the time unused`].filter(Boolean)
    return {
      label,
      cls: out ? 'mistake' : upTo(low / timed.length + 0.02 * rushed + unused / 10, CLOCK),
      note: out ? 'Lost with almost no time left' : notes.join(', ') || 'Never short of time or rushed into a bad move',
    }
  }
}
