// A small plan for each week, made from what costs you the most in your own games. No DOM, no files.
import { DRILLS, type Drill } from '../endgames/drills'
import { weaknesses, type Studied, type Theme } from '../improve/lessons'
import { LESSONS, type Lesson } from '../lessons/lessons'
import type { Progress } from '../practice/puzzles'

export const GOAL = 10 // puzzles
export const NEEDED = 5 // checked games, before there is a plan
const RECENT = 30 // games it looks at

/** Fixed for the week, so checking more games doesn't change what you are in the middle of. */
export interface Plan {
  week: number // the day number of its Monday
  theme: Theme
  count: number // mistakes of this kind…
  games: number // …in this many games
  lesson: string
  puzzles: string // their theme
  drill: string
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
/** Puzzles that train against a weakness. */
export const puzzlesFor = (theme: Theme) => TEACH[theme].map((id) => LESSONS.find((l) => l.id === id)?.theme).find(Boolean) ?? 'quietMove'
const ENDINGS: Partial<Record<Theme, string>> = { mate: 'Checkmates', missedMate: 'Checkmates', pawn: 'Pawn endings' }

export const mondayOf = (day: number) => day - ((day + 3) % 7) // day 0 was a Thursday

export const lessonOf = (plan: Plan): Lesson | undefined => LESSONS.find((l) => l.id === plan.lesson)
export const drillOf = (plan: Plan): Drill | undefined => DRILLS.find((d) => d.id === plan.drill)

/** The plan, if it is this week's and what it names is still in the app. */
export const current = (plan: Plan | undefined, day: number) =>
  plan?.week === mondayOf(day) && lessonOf(plan) && drillOf(plan) ? plan : undefined

/** `games` are newest first. Nothing with too few games, or no mistakes in them. */
export function make(games: Studied[], lessons: Record<string, number>, endgames: Progress, day: number): Plan | undefined {
  const recent = games.slice(0, RECENT)
  if (recent.length < NEEDED) return
  const weak = weaknesses(recent)
  const worst = weak.find((w) => w.theme !== 'quiet') ?? weak[0] // as on the Improve screen
  if (!worst) return
  const week = mondayOf(day)
  const turn = <T>(all: T[]) => all[(week / 7 | 0) % all.length] // once all are done, a different one each week

  const taught = TEACH[worst.theme].map((id) => LESSONS.find((l) => l.id === id)!)
  const lesson = taught.find((l) => (lessons[l.id] ?? 0) < l.steps.length) ?? turn(taught)
  const learned = (d: Drill) => (endgames[d.id]?.level ?? 0) >= 2
  const group = DRILLS.filter((d) => d.group === ENDINGS[worst.theme])
  const drill = [...group, ...DRILLS].find((d) => !learned(d)) ?? turn(DRILLS)
  return {
    week, theme: worst.theme, count: worst.count, games: recent.length,
    lesson: lesson.id, puzzles: lesson.theme ?? 'quietMove', drill: drill.id, solved: [],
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
