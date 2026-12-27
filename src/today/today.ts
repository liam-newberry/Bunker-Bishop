// What there is to do today, and how many days in a row you kept at it. No DOM, no files.
import { outcome } from '../saved'
import { NEEDED } from '../plan/plan'
import type { GameRecord } from '../types'

/** "2026.12.25" as a day number, the same as `today()` gives. Nothing for "????.??.??". */
export function dayOf(date: string): number | undefined {
  const [, y, m, d] = /^(\d{4})\.(\d\d)\.(\d\d)$/.exec(date) ?? []
  return y ? Date.UTC(Number(y), Number(m) - 1, Number(d)) / 86_400_000 : undefined
}

/** Days in a row up to today. Today not done yet doesn't break it. */
export function streak(days: Set<number>, today: number): number {
  let count = 0
  for (let day = days.has(today) ? today : today - 1; days.has(day); day--) count++
  return count
}

/** Every day you did something. The dates of games and puzzles speak only for the time before days were counted:
 *  a game carries the day it began, which need not be the day it was played. */
export function daysWith(counted: Set<number>, dates: string[]): Set<number> {
  const first = Math.min(...counted) // Infinity when nothing was counted yet
  return new Set([...counted, ...dates.flatMap((date) => dayOf(date) ?? []).filter((day) => day < first)])
}

export const longest = (days: Set<number>) => Math.max(0, ...[...days].map((day) => (days.has(day + 1) ? 0 : streak(days, day))))

/** The last few weeks, Monday first, up to the end of this one. */
export function calendar(days: Set<number>, today: number, weeks = 5) {
  const monday = today - ((today + 3) % 7) // day 0 was a Thursday
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const day = monday - (weeks - 1) * 7 + i
    return { day, done: days.has(day), today: day === today, later: day > today }
  })
}

export interface Found {
  games: GameRecord[] // finished ones against the bot, coached ones too
  playedToday?: boolean // one ended today, whenever it began
  unfinished?: string // who you are in the middle of a game with
  dailyDone: boolean
  mistakes: { due: number; all: number; checked: number } // `checked` counts games
  lines: { due: number; started: number }
}
export interface Task { id: 'play' | 'daily' | 'improve' | 'openings'; name: string; about: string; button: string; done: boolean }

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`

export function tasks({ games, playedToday, unfinished, dailyDone, mistakes, lines }: Found, today: number): Task[] {
  const played = games.filter((g) => dayOf(g.date) === today)
  const won = played.filter((g) => outcome(g) === 'win').length
  const list: Task[] = [
    {
      id: 'play', name: 'Play a game', done: !!played.length || !!playedToday,
      about: unfinished ? `Your game with ${unfinished} is waiting.` : played.length ? `${count(played.length, 'game')} today, ${won} won.` : playedToday ? 'Done for today.' : 'Against a bot, or for your Elo.',
      button: unfinished ? 'Carry on' : played.length || playedToday ? 'Play again' : 'Play',
    },
    { id: 'daily', name: 'Puzzle of the day', done: dailyDone, about: dailyDone ? 'Solved. A new one comes tomorrow.' : 'One puzzle, new every day.', button: dailyDone ? 'More puzzles' : 'Solve' },
    {
      id: 'improve', name: 'Practice your mistakes', done: !!mistakes.all && !mistakes.due,
      about: !mistakes.all && mistakes.checked ? `Nothing to try again from ${count(mistakes.checked, 'checked game')}. Check more to find some.` : mistakes.due ? `${count(mistakes.due, 'position')} from your own games ${mistakes.due === 1 ? 'is' : 'are'} ready.` : 'All caught up. They come back when it is time.',
      button: mistakes.due ? 'Practice' : mistakes.all ? 'Improve' : 'Check more',
    },
    {
      id: 'openings', name: 'Openings', done: !!lines.started && !lines.due,
      about: lines.due ? `${count(lines.due, 'line')} to review.` : lines.started ? 'Nothing to review. You could learn a new line.' : 'Learn your first line.',
      button: lines.due ? 'Review' : 'Learn a line',
    },
  ]
  // Until enough games are checked, the plan says how to get there, with its own button.
  return list.filter((t) => t.id !== 'improve' || mistakes.all || mistakes.checked >= NEEDED)
}
