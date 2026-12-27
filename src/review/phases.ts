// A grade for each part of a game, worked out from the review. No DOM.
import { gameAccuracy } from './accuracy'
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

const cap = (cp: number) => Math.max(-1000, Math.min(1000, cp))
const average = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length

/** From a share of 0..1 (higher is better) to one of our grade icons. */
const tier = (share: number): MoveClass =>
  share >= 0.9 ? 'great' : share >= 0.75 ? 'best' : share >= 0.6 ? 'good' : share >= 0.45 ? 'inaccuracy' : share >= 0.3 ? 'mistake' : 'blunder'

/** How the average of the moves (0..100) reads as a share: 90 and up is top. */
const fromAccuracy = (accuracy: number) => Math.max(0, (accuracy - 20) / 75)

/** `parity` is 0 when the side makes the first move of the game, else 1. */
export function phaseGrades(reviewed: ReviewedMove[], game: GameRecord, side: 'white' | 'black', parity: number): PhaseGrade[] {
  const mine = reviewed.flatMap((move, i) => (i % 2 === parity ? [{ move, i }] : []))
  const sign = side === 'white' ? 1 : -1

  const during = (phase: Phase) => mine.filter(({ i }) => phaseOf(game.moves[i]?.fenBefore ?? '', i) === phase)
  const opening = during('opening')
  const openings: PhaseGrade =
    opening.length < 3
      ? { label: 'Openings', note: 'Too few opening moves' }
      : (() => {
          const accuracy = average(opening.map(({ move }) => move.accuracy))
          return { label: 'Openings', cls: tier(fromAccuracy(accuracy)), note: `${gameAccuracy(opening.map(({ move }) => move)).toFixed(0)}% accuracy over ${opening.length} opening moves` }
        })()

  const chances = mine.filter(({ move }) => ['brilliant', 'great', 'miss'].includes(move.cls))
  const found = chances.filter(({ move }) => move.cls !== 'miss').length
  const tactics: PhaseGrade = chances.length
    ? { label: 'Tactics', cls: tier(found / chances.length), note: `Found ${found} of ${chances.length} tactical chances` }
    : { label: 'Tactics', note: 'No tactical chances' }

  const ahead = mine.filter(({ i }) => i > 0 && sign * cap(reviewed[i - 1].cpWhite) >= 150)
  const stage = (label: string, picked: typeof mine): PhaseGrade => {
    if (picked.length < 3) return { label, note: `Too few ${label.toLowerCase()} moves` }
    const accuracy = average(picked.map(({ move }) => move.accuracy))
    return { label, cls: tier(fromAccuracy(accuracy)), note: `${gameAccuracy(picked.map(({ move }) => move)).toFixed(0)}% accuracy over ${picked.length} moves` }
  }
  const middlegame = stage('Middlegame', during('middlegame'))
  const endgames = stage('Endgame', during('endgame'))

  const conversion: PhaseGrade =
    ahead.length < 3
      ? { label: 'Conversion', note: ahead.length ? 'Too few moves while ahead' : 'Never clearly ahead' }
      : (() => {
          const accuracy = average(ahead.map(({ move }) => move.accuracy))
          return { label: 'Conversion', cls: tier(fromAccuracy(accuracy)), note: `${gameAccuracy(ahead.map(({ move }) => move)).toFixed(0)}% accuracy while ahead` }
        })()

  const blunders = mine.filter(({ move }) => move.cls === 'blunder').length
  const mistakes = mine.filter(({ move }) => move.cls === 'mistake' || move.cls === 'miss').length
  const bad = blunders * 2 + mistakes
  const errors: PhaseGrade =
    mine.length < 5
      ? { label: 'Blunders', note: 'Too few moves' }
      : { label: 'Blunders', cls: bad === 0 ? 'great' : bad <= 1 ? 'best' : bad <= 2 ? 'good' : bad <= 4 ? 'inaccuracy' : bad <= 6 ? 'mistake' : 'blunder', note: `${blunders} blunders, ${mistakes} mistakes` }

  const { baseMs } = game.timeControl
  const clocks = mine.map(({ i }) => game.moves[i]?.clockMs ?? 0).filter((ms) => ms > 0) // 0: not saved
  const clock: PhaseGrade =
    !baseMs || !clocks.length
      ? { label: 'Clock', note: baseMs ? 'No clock times saved' : 'No clock' }
      : (() => {
          const low = clocks.filter((ms) => ms < baseMs * 0.1).length / clocks.length // time trouble
          return { label: 'Clock', cls: tier(1 - low * 2), note: `${Math.round(low * 100)}% of moves in time trouble` }
        })()

  return [openings, middlegame, endgames, tactics, errors, conversion, clock]
}
