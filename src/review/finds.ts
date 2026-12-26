// How hard a move was to find: how many people would have played it. No DOM.
import type { MoveClass, ReviewedMove } from '../types'
import type { Odds } from './rating'

/** For moves worth a word, by their place in the game: how likely players at each of LEVELS were to find the right move. */
export type Finds = Record<number, number[]>

const TELLING: MoveClass[] = ['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder']

export const findsOf = (reviewed: ReviewedMove[], odds: Odds[]): Finds =>
  Object.fromEntries(reviewed.flatMap(({ cls }, i) => (TELLING.includes(cls) && odds[i].best ? [[i, odds[i].best!.map((p) => Math.round(p * 1000) / 1000)]] : [])))

function share(p: number) {
  if (p >= 0.95) return 'nearly all'
  if (p >= 0.55) return `${Math.round(p * 10)} in 10`
  return p < 0.01 ? 'almost no' : `1 in ${Math.round(1 / p)}`
}

/** "Estimate: 1 in 4 beginners, 1 in 2 club players and 9 in 10 masters would find Qf2." Players rated 1000, 1800 and 2600. */
export const findable = (san: string, [low, mid, high]: number[]) =>
  `Estimate: ${share(low)} beginners, ${share(mid)} club players and ${share(high)} masters would find ${san}.`
