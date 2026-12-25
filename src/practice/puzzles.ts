// Puzzles made from your own mistakes, and when each should come back. No DOM.
import type { Lesson, Studied } from '../improve/lessons'

export interface Puzzle extends Lesson { id: string; against: string; at: string }
/** `level` is how many times running it was solved unaided; `due` is a day number. */
export type Progress = Record<string, { level: number; due: number }>

const WAIT = [1, 3, 7, 21, 60] // days until a solved puzzle comes back, longer each time

/** Days since 1970 on this computer's calendar. */
export const today = (now = new Date()) => Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000)

/**
 * Only positions where one move stood out: with several good moves there is nothing to find. A chance
 * missed several moves running makes one puzzle, the one that cost the most. The same square much
 * later in the game is another chance.
 */
export const puzzles = (book: Record<string, Studied>): Puzzle[] =>
  Object.entries(book).flatMap(([key, { lessons, against, at }]) => {
    const clear = lessons.filter((l) => l.clear && l.best)
    const same = (a: Lesson, b: Lesson) => a.best.slice(2) === b.best.slice(2) && Math.abs(a.ply - b.ply) <= 4
    return clear.filter((l) => !clear.some((o) => o !== l && same(o, l) && (o.lost > l.lost || (o.lost === l.lost && o.ply < l.ply)))).map((l) => ({ ...l, id: `${key.replace(/:(white|black)$/, '')}#${l.ply}` /* a move has only one side */, against, at }))
  })

/** Those to do now: what is due again first, then new ones, the costliest mistakes first. */
export function due(all: Puzzle[], progress: Progress, day: number): Puzzle[] {
  const old = all.filter((p) => progress[p.id] && progress[p.id].due <= day).sort((a, b) => progress[a.id].due - progress[b.id].due)
  const fresh = all.filter((p) => !progress[p.id]).sort((a, b) => b.lost - a.lost)
  return [...old, ...fresh]
}

/** Solved unaided, it waits longer each time. With help, it comes back tomorrow. */
export function record(progress: Progress, id: string, unaided: boolean, day: number): Progress {
  const level = unaided ? (progress[id]?.level ?? 0) + 1 : 0
  return { ...progress, [id]: { level, due: day + WAIT[Math.min(Math.max(level, 1), WAIT.length) - 1] } }
}

/** Solved unaided at least twice, on different days. */
export const learned = (all: Puzzle[], progress: Progress) => all.filter((p) => (progress[p.id]?.level ?? 0) >= 2).length
