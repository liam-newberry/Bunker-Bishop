// Your usual grade for each part of a game, and whether it is changing. No DOM.
import { TIERS } from '../review/phases'
import type { MoveClass } from '../types'
import type { Entry } from './breakdown'
import { SPAN } from './progress'

export const PARTS = ['Openings', 'Middlegame', 'Endgame', 'Tactics', 'Blunders', 'Conversion', 'Clock']

/** Graded games before anything is called usual: one grade can be off. */
export const ENOUGH = 5
/** Of a step between grades. Smaller changes are not worth a word. */
const STEADY = 0.5

export interface Part {
  label: string
  latest: MoveClass[] // up to ten, oldest first
  count: number // graded games in all
  usual?: MoveClass
  trend?: 'up' | 'down' | 'same'
}

const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
const variance = (list: number[]) => list.reduce((sum, n) => sum + (n - mean(list)) ** 2, 0) / (list.length - 1)

/** The latest ten against the ten before. Grades jump about from game to game, so it has to be more than luck would do. */
function trendOf(steps: number[]): Part['trend'] {
  if (steps.length < SPAN * 2) return
  const [now, before] = [steps.slice(-SPAN), steps.slice(-SPAN * 2, -SPAN)]
  const by = mean(before) - mean(now) // lower steps are better grades
  const luck = 2 * Math.sqrt((variance(now) + variance(before)) / SPAN)
  return Math.abs(by) < STEADY || Math.abs(by) < luck ? 'same' : by > 0 ? 'up' : 'down'
}

/** Newest game first in. Without parts that were never graded. `weakest` is the lowest one, if it is low. */
export function usualGrades(entries: Entry[]): { parts: Part[]; weakest?: string } {
  const found = PARTS.map((label) => {
    const steps = entries.map(({ summary }) => TIERS.indexOf(summary?.grades?.[label] as MoveClass)).filter((step) => step >= 0).reverse()
    const latest = steps.slice(-SPAN)
    const average = steps.length >= ENOUGH ? mean(latest) : undefined
    const part: Part = { label, latest: latest.map((step) => TIERS[step]), count: steps.length, usual: average === undefined ? undefined : TIERS[Math.round(average)], trend: trendOf(steps) }
    return { part, average }
  }).filter(({ part }) => part.count)
  const [worst] = found.filter(({ average }) => (average ?? 0) >= TIERS.indexOf('inaccuracy') - 0.5).sort((a, b) => b.average! - a.average!)
  return { parts: found.map(({ part }) => part), weakest: worst?.part.label }
}
