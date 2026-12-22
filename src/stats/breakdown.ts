// Where your results come from: by color, clock and opening. No DOM.
import { clockKind, mySide, outcome, type Outcome, type Summary } from '../saved'
import type { GameRecord } from '../types'

export interface Entry { game: GameRecord; summary?: Summary }
export interface Row { name: string; win: number; draw: number; loss: number; games: number; accuracy?: number }

const KINDS = ['Bullet', 'Blitz', 'Rapid', 'Classical', 'No clock']
const average = (list: number[]) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : undefined)

/** Your share of the points: a draw counts half. */
export const score = ({ win, draw, games }: Row) => Math.round(((win + draw / 2) / games) * 100)

/** One row per group, leaving out games without one. */
function rows(entries: Entry[], group: (entry: Entry) => string | undefined): Row[] {
  const found = new Map<string, { results: Outcome[]; accuracy: number[] }>()
  for (const entry of entries) {
    const name = group(entry)
    const result = outcome(entry.game)
    if (!name || !result) continue
    const row = found.get(name) ?? { results: [], accuracy: [] }
    found.set(name, row)
    row.results.push(result)
    if (entry.summary?.accuracy !== undefined) row.accuracy.push(entry.summary.accuracy)
  }
  return [...found].map(([name, { results, accuracy }]) => {
    const count = (kind: Outcome) => results.filter((r) => r === kind).length
    return { name, win: count('win'), draw: count('draw'), loss: count('loss'), games: results.length, accuracy: average(accuracy) }
  })
}

export const byColor = (entries: Entry[]) =>
  rows(entries, ({ game }) => (mySide(game) === 'white' ? 'As White' : 'As Black')).sort((a, b) => (a.name > b.name ? -1 : 1))

export const byClock = (entries: Entry[]) =>
  rows(entries, ({ game }) => clockKind(game.timeControl)).sort((a, b) => KINDS.indexOf(a.name) - KINDS.indexOf(b.name))

/** The openings you meet most. "Sicilian Defense: Najdorf" counts as "Sicilian Defense". */
export const byOpening = (entries: Entry[], limit = 8) =>
  rows(entries, ({ summary }) => summary?.opening?.split(/[:,]/)[0].trim())
    .sort((a, b) => b.games - a.games || score(b) - score(a))
    .slice(0, limit)

/** Wins in a row: now, and the most ever. Newest game first. */
export function streaks(entries: Entry[]) {
  const results = entries.flatMap(({ game }) => outcome(game) ?? [])
  const first = results.findIndex((r) => r !== 'win')
  let best = 0
  let run = 0
  for (const r of results) best = Math.max(best, (run = r === 'win' ? run + 1 : 0))
  return { current: first < 0 ? results.length : first, best }
}

/** Average accuracy of your latest games, and of the same number before them. Newest first. */
export function form(entries: Entry[], count = 10) {
  const known = entries.flatMap(({ summary }) => summary?.accuracy ?? [])
  return { now: average(known.slice(0, count)), before: known.length >= count * 2 ? average(known.slice(count, count * 2)) : undefined, games: Math.min(count, known.length) }
}
