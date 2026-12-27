// Puzzles made from your own mistakes, and when each should come back. No DOM.
import type { Lesson, Studied } from '../improve/lessons'

export interface Puzzle extends Lesson { id: string; against: string; at: string
  times: number // games you made this mistake in, in this position…
  ago: number // …and how many games ago the last one was
}
/** `level` is how many times running it was solved unaided; `due` is a day number. */
export type Progress = Record<string, { level: number; due: number }>

const WAIT = [1, 3, 7, 21, 60] // days until a solved puzzle comes back, longer each time

/** Days since 1970 on this computer's calendar. */
export const today = (now = new Date()) => Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000)

export const REPEATED = 3 // games with the same mistake, before it counts as one you repeat
const LATELY = 50 // games

/**
 * Only positions where one move stood out: with several good moves there is nothing to find. A chance
 * missed several moves running makes one puzzle, the one that cost the most. The same square much
 * later in the game is another chance. The same mistake in the same position makes one puzzle however many
 * games it was in, from the newest: made again, it is there to do again. One you repeat is always in.
 * `book` is newest first.
 */
export const puzzles = (book: Record<string, Studied>): Puzzle[] => {
  const games = Object.entries(book)
  const habit = (l: Lesson) => `${l.fen.split(' ', 4).join(' ')} ${l.uci}` // the position without its move numbers
  const times = new Map<string, number>()
  for (const [, { lessons }] of games) for (const h of new Set(lessons.map(habit))) times.set(h, (times.get(h) ?? 0) + 1)
  const repeated = (l: Lesson) => times.get(habit(l))! >= REPEATED && l.best !== l.uci
  const seen = new Set<string>()
  return games.flatMap(([key, { lessons, against, at }], ago) => {
    const worth = lessons.filter((l) => l.best && (l.clear || repeated(l)))
    const same = (a: Lesson, b: Lesson) => a.best.slice(2) === b.best.slice(2) && Math.abs(a.ply - b.ply) <= 4
    return worth
      .filter((l) => repeated(l) || !worth.some((o) => o !== l && same(o, l) && (o.lost > l.lost || (o.lost === l.lost && o.ply < l.ply))))
      .filter((l) => !seen.has(habit(l)) && seen.add(habit(l)))
      .map((l) => ({ ...l, id: `${key.replace(/:(white|black)$/, '')}#${l.ply}` /* a move has only one side */, against, at, times: times.get(habit(l))!, ago }))
  })
}

const total = (p: Puzzle) => p.lost * p.times
/** The same wrong move in the same position, game after game, and still lately. The costliest first. */
export const repeats = (all: Puzzle[]) => all.filter((p) => p.times >= REPEATED && p.ago < LATELY).sort((a, b) => total(b) - total(a))

/** Those to do now: what is due again first, then new ones, the costliest mistakes first. */
export function due(all: Puzzle[], progress: Progress, day: number): Puzzle[] {
  const old = all.filter((p) => progress[p.id] && progress[p.id].due <= day).sort((a, b) => progress[a.id].due - progress[b.id].due)
  const fresh = all.filter((p) => !progress[p.id]).sort((a, b) => total(b) - total(a))
  return [...old, ...fresh]
}

/** Solved unaided, it waits longer each time. With help, it comes back tomorrow. */
export function record(progress: Progress, id: string, unaided: boolean, day: number): Progress {
  const level = unaided ? (progress[id]?.level ?? 0) + 1 : 0
  return { ...progress, [id]: { level, due: day + WAIT[Math.min(Math.max(level, 1), WAIT.length) - 1] } }
}

/** Solved unaided at least twice, on different days. */
export const isLearned = (p: Puzzle, progress: Progress) => (progress[p.id]?.level ?? 0) >= 2
export const learned = (all: Puzzle[], progress: Progress) => all.filter((p) => isLearned(p, progress)).length
