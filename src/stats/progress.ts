// Whether you are getting better: your latest games against the ones before them. No DOM.
import { CLOCKS, gamesOf, type Ledger } from '../rated/rating'
import { average, type Entry } from './breakdown'
import type { Played } from './stats'

/** How many games each side of the comparison has. */
export const SPAN = 10
/** Smaller changes than these are luck as easily as progress. */
const STEADY = { rating: 15, accuracy: 1.5 }

/** The average of the latest games less that of as many before them. Oldest first; nothing without enough games. */
export function change(values: number[]): number | undefined {
  if (values.length < SPAN * 2) return
  return Math.round((average(values.slice(-SPAN))! - average(values.slice(-SPAN * 2, -SPAN))!) * 10) / 10
}

/** The rating to show: the Elo you play for most lately, or the estimate until that has enough games. */
export function mainRating(played: Played[], ledger?: Ledger): { name: string; games: Played[] } | undefined {
  const recent = ledger?.games.slice(-20) ?? []
  const count = (clock: string) => recent.filter((g) => g.clock === clock).length
  const clock = [...CLOCKS].sort((a, b) => count(b) - count(a))[0]
  const rated = ledger ? gamesOf(ledger, clock) : []
  if (rated.length >= SPAN || (rated.length && !played.length)) return { name: `${clock} Elo`, games: rated }
  if (played.length) return { name: 'Estimated rating', games: played }
}

/** Accuracy after each reviewed game, averaged over the latest ten so far. Newest game first in, oldest first out. */
export function accuracyLine(entries: Entry[]): { each: number[]; line: number[] } {
  const each = entries.flatMap(({ summary }) => summary?.accuracy ?? []).reverse()
  return { each, line: each.map((_, i) => average(each.slice(Math.max(0, i + 1 - SPAN), i + 1))!) }
}

/** The answer in a few words, or nothing when it is too early to tell. */
export function verdict(rating?: number, accuracy?: number): string | undefined {
  const way = (by: number | undefined, steady: number) => (by === undefined ? undefined : Math.abs(by) < steady ? 0 : Math.sign(by))
  const [r, a] = [way(rating, STEADY.rating), way(accuracy, STEADY.accuracy)]
  if (r === undefined && a === undefined) return
  if (r && a && r !== a) return r > 0 ? 'Your rating is up, your accuracy is down' : 'Your accuracy is up, your rating is down'
  const both = r || a || 0
  if (!both) return 'Holding steady'
  if (both < 0) return 'A dip lately'
  return a === undefined ? 'Your rating is going up' : r === undefined ? 'Your accuracy is going up' : 'You’re getting better'
}
