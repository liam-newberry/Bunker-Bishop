// A small plan for each week, made from what costs you the most in your own games. No DOM, no files.
import { DRILLS, type Drill } from '../endgames/drills'
import { THEMES, weaknesses, type Studied, type Theme } from '../improve/lessons'
import { LESSONS, type Lesson } from '../lessons/lessons'
import type { Progress } from '../practice/puzzles'

export const GOAL = 10 // puzzles
export const NEEDED = 5 // checked games, before there is a plan
export const RECENT = 30 // games it looks at

/** Fixed for the week, so checking more games doesn't change what you are in the middle of. */
export interface Plan {
  week: number // the day number of its Monday
  theme: Theme
  count: number // mistakes of this kind…
  games: number // …in this many games
  lesson: string
  puzzles: string // their theme
  drill?: string // only when an endgame has to do with it
  solved: string[] // puzzles
  lessonDone?: true
  drillDone?: true
}

/** The lessons for each weakness, in order. Their puzzles go with them. */
const TEACH: Record<Theme, string[]> = {
  loose: ['loose', 'guard', 'trapped'],
  fork: ['fork', 'attraction'],
  line: ['pin', 'skewer', 'discovered', 'double-check'],
  mate: ['back-rank', 'support', 'defend', 'f7', 'smothered', 'escape'],
  pawn: ['passed', 'promotion', 'king-pawn'],
  chance: ['loose', 'fork', 'guard', 'pin', 'skewer', 'discovered', 'trapped', 'deflection', 'intermezzo', 'attraction', 'double-check'],
  missedMate: ['support', 'back-rank', 'ladder', 'opera', 'arabian', 'f7', 'smothered', 'bishops', 'sacrifice'],
  quiet: ['outposts', 'files', 'trade', 'rook-endings', 'king-pawn'],
}
const OTHER = 'quietMove' // puzzles, where a lesson has none of its own
/** Puzzles that train against a weakness. */
export const puzzlesFor = (theme: Theme) => TEACH[theme].map((id) => LESSONS.find((l) => l.id === id)?.theme).find(Boolean) ?? OTHER
const ENDINGS: Partial<Record<Theme, string>> = { mate: 'Checkmates', missedMate: 'Checkmates', pawn: 'Pawn endings' }
const ENDINGS_FOR: Record<string, string> = { 'king-pawn': 'Pawn endings', 'rook-endings': 'Rook endings' } // by lesson

export const mondayOf = (day: number) => day - ((day + 3) % 7) // day 0 was a Thursday

export const lessonOf = (plan: Plan): Lesson | undefined => LESSONS.find((l) => l.id === plan.lesson)
export const drillOf = (plan: Plan): Drill | undefined => DRILLS.find((d) => d.id === plan.drill)

/** The plan, if it is this week's and what it names is still in the app. */
export const current = (plan: Plan | undefined, day: number) =>
  plan?.week === mondayOf(day) && Object.hasOwn(THEMES, plan.theme) && lessonOf(plan) && (!plan.drill || drillOf(plan)) &&
  (plan.puzzles === OTHER || LESSONS.some((l) => l.theme === plan.puzzles)) ? plan : undefined

/** What to work on: the costliest kind of mistake lately. `games` are newest first.
 *  A named weakness is easier to work on than "quieter mistakes", even when those cost more. */
export function worstOf(games: Studied[]) {
  const weak = weaknesses(games.slice(0, RECENT))
  return weak.find((w) => w.theme !== 'quiet') ?? weak[0]
}

export type Step = 'lesson' | 'puzzles' | 'drill'
/** What is left to do, in order. */
export const left = (plan: Plan): Step[] => [
  ...(plan.lessonDone ? [] : ['lesson' as const]),
  ...(plan.solved.length >= GOAL ? [] : ['puzzles' as const]),
  ...(plan.drillDone || !plan.drill ? [] : ['drill' as const]),
]

/** Games graded the way they are now. Older grades are too different to plan from. */
export const fair = (games: Studied[]) => games.filter((g) => !g.old)

/** `games` are newest first. Nothing with too few games, or no mistakes in them. */
export function make(games: Studied[], lessons: Record<string, number>, endgames: Progress, day: number): Plan | undefined {
  const recent = fair(games).slice(0, RECENT)
  if (recent.length < NEEDED) return
  const worst = worstOf(recent)
  if (!worst) return
  const week = mondayOf(day)
  const turn = <T>(all: T[]) => all[(week / 7 | 0) % all.length] // once all are done, a different one each week

  const taught = TEACH[worst.theme].map((id) => LESSONS.find((l) => l.id === id)!)
  const lesson = taught.find((l) => (lessons[l.id] ?? 0) < l.steps.length) ?? turn(taught)
  const learned = (d: Drill) => (endgames[d.id]?.level ?? 0) >= 2
  const group = DRILLS.filter((d) => d.group === (ENDINGS[worst.theme] ?? ENDINGS_FOR[lesson.id]))
  const drill = group.find((d) => !learned(d)) ?? (group.length ? turn(group) : undefined)
  return {
    week, theme: worst.theme, count: worst.count, games: recent.length,
    lesson: lesson.id, puzzles: lesson.theme ?? OTHER, ...(drill && { drill: drill.id }), solved: [],
  }
}

/** Something you finished. */
export type Did = { lesson: string } | { drill: string } | { puzzle: string; themes: string[] }

/** The plan with this ticked off, or the same one if it isn't part of it. */
export function tick(plan: Plan, did: Did): Plan {
  if ('lesson' in did) return did.lesson === plan.lesson && !plan.lessonDone ? { ...plan, lessonDone: true } : plan
  if ('drill' in did) return did.drill === plan.drill && !plan.drillDone ? { ...plan, drillDone: true } : plan
  const counts = did.themes.includes(plan.puzzles) && plan.solved.length < GOAL && !plan.solved.includes(did.puzzle)
  return counts ? { ...plan, solved: [...plan.solved, did.puzzle] } : plan
}
