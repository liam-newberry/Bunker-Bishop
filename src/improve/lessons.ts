// What your mistakes have in common, worked out from reviewed games. No DOM, no files.
import { makeFen, parseFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
import { position } from '../coach/facts'
import { winPercent, type Evidenced } from '../review/analyse'
import type { Evaluation } from '../review/engine'
import { cause, type Cause } from '../review/explain'
import type { Kind } from '../review/motifs'
import { PHASES, phaseOf, type Phase } from '../review/phases'
import { mySide } from '../saved'
import type { GameRecord } from '../types'

export type { Phase }
export const THEMES = {
  loose: 'Leaving pieces to be taken',
  fork: 'Walking into forks',
  line: 'Pins, skewers and hidden attacks',
  mate: 'Letting in a mate attack',
  pawn: 'Letting a pawn promote',
  chance: 'Missing a chance to win material',
  missedMate: 'Missing a forced mate',
  quiet: 'Quieter mistakes',
}
export type Theme = keyof typeof THEMES
export const TIPS: Record<Theme, string> = {
  loose: 'Before each move, check every piece of yours: is it attacked, and is it guarded?',
  fork: 'Look at where their knights and queen can land next, and what they would hit from there.',
  line: 'Watch for your pieces standing in line with your king or queen on a file, rank or diagonal.',
  mate: 'When their queen comes near your king, look at every check they have before you move.',
  pawn: 'Stop a passed pawn early. The further it gets, the more it takes to hold it.',
  chance: 'After each of their moves, ask what it left behind. Look at every capture and check.',
  missedMate: 'When their king is short of squares, look at every check to the end.',
  quiet: 'Nothing was simply lost here. Look for your worst-placed piece, and what they want to do next.',
}

/** One mistake of yours. */
export interface Lesson {
  ply: number
  fen: string // before the move
  uci: string
  best: string
  theme: Theme
  phase: Phase
  lost: number // winning chance given away, 0..100
  clear: boolean // one move stood out, so it makes a fair puzzle
  low: boolean // with under a tenth of the clock left
  mate?: number // moves to the forced mate there was
}

/** Everything kept about one game. */
export interface Studied {
  old?: true // graded the old way: still shown, but to be studied again
  at: string // the day it was played
  against: string
  lessons: Lesson[]
  moves: Record<Phase, [moves: number, lost: number]> // your moves in each part, and the chances they cost
  low: [moves: number, mistakes: number] // in time trouble
  calm: [moves: number, mistakes: number] // with time left
}

const BAD = ['mistake', 'miss', 'blunder']
const GROUP: Partial<Record<Kind, Theme>> = {
  fork: 'fork', pin: 'line', pinned: 'line', skewer: 'line', discovered: 'line', doubleCheck: 'line', mate: 'mate', promotion: 'pawn',
}
export const themeOf = ({ how, kind }: Cause): Theme =>
  how === 'quiet' ? 'quiet' : how === 'missed' ? (kind === 'mate' ? 'missedMate' : 'chance') : (GROUP[kind!] ?? 'loose')

const blackFirst = (game: GameRecord) => game.moves[0]?.fenBefore.split(' ')[1] === 'b'

/** The numbers of your moves in this game. */
export function mine(game: GameRecord): number[] {
  const side = mySide(game)
  if (!side) return []
  const parity = (side === 'white') === blackFirst(game) ? 1 : 0
  return game.moves.flatMap((_, i) => (i % 2 === parity ? [i] : []))
}

const lowOn = (game: GameRecord, i: number) => {
  const { baseMs } = game.timeControl
  const left = game.moves[i].clockMs
  return baseMs > 0 && left > 0 && left < baseMs / 10
}

/** Works out what went wrong in one reviewed game. `look` asks the engine about a position. */
export async function study(game: GameRecord, reviewed: Evidenced[], look: (fen: string) => Promise<Evaluation>): Promise<Studied> {
  const moves = Object.fromEntries(PHASES.map((p) => [p, [0, 0]])) as unknown as Studied['moves']
  const low: Studied['low'] = [0, 0]
  const calm: Studied['calm'] = [0, 0]
  const lessons: Lesson[] = []
  const timed = game.moves.some((m) => m.clockMs > 0) && game.timeControl.baseMs > 0
  for (const i of mine(game)) {
    const [move, graded] = [game.moves[i], reviewed[i]]
    const phase = phaseOf(move.fenBefore, i)
    const bad = BAD.includes(graded.cls)
    moves[phase][0]++
    moves[phase][1] += graded.winDrop
    if (timed && move.clockMs > 0) { // a move without a clock says nothing
      const bucket = lowOn(game, i) ? low : calm
      bucket[0]++
      if (bad) bucket[1]++
    }
    if (!bad) continue
    // What the review saw, if it was kept, so the lesson agrees with the grade.
    const before = graded.before ?? (await look(move.fenBefore))
    const after = graded.after ?? (await look(game.moves[i + 1]?.fenBefore ?? ending(game)))
    const gap = before.second === undefined ? 100 : winPercent(before.cp) - winPercent(before.second)
    lessons.push({
      ply: i, fen: move.fenBefore, uci: move.uci, best: before.best || graded.bestUci,
      theme: themeOf(cause(move.fenBefore, move.uci, before, after)),
      phase, lost: graded.winDrop, clear: gap >= 5 && before.best !== move.uci, low: timed && lowOn(game, i),
      ...(before.mate !== undefined && before.mate > 0 && { mate: before.mate }),
    })
  }
  return { at: game.date, against: rival(game), lessons, moves, low, calm }
}

export const rival = (game: GameRecord) => (mySide(game) === 'white' ? game.black : game.white)

/** The position after the last move. */
function ending({ moves }: GameRecord) {
  const last = moves[moves.length - 1]
  const pos = position(last.fenBefore)
  pos.play(parseUci(last.uci)!)
  return makeFen(pos.toSetup())
}

/** What was learned from these games. Not from the other side of one, seen through an account since removed. */
export const known = (all: { key: string; against: string }[], book: Record<string, Studied>) =>
  Object.fromEntries(all.flatMap(({ key, against }) => (book[key]?.against === against ? [[key, book[key]]] : [])))

export interface Weakness { theme: Theme; count: number; lost: number }

/** Your mistakes by theme, the costliest first. */
export function weaknesses(games: Studied[]): Weakness[] {
  const found = new Map<Theme, Weakness>()
  for (const { theme, lost } of games.flatMap((g) => g.lessons)) {
    const w = found.get(theme) ?? { theme, count: 0, lost: 0 }
    found.set(theme, { theme, count: w.count + 1, lost: w.lost + lost })
  }
  return [...found.values()].sort((a, b) => b.lost - a.lost)
}

const ENOUGH = 40 // moves, before a part of the game is judged

/** Chances lost per move in each part of the game, for the parts with enough moves. */
export function byPhase(games: Studied[]) {
  return PHASES.map((phase) => {
    const [moves, lost] = games.reduce(([m, l], g) => [m + g.moves[phase][0], l + g.moves[phase][1]], [0, 0])
    return { phase, moves, perMove: moves >= ENOUGH ? lost / moves : undefined }
  })
}

/** How much more often you slip when short of time, once there is enough to go on. */
export function clockTrouble(games: Studied[]) {
  const sum = (key: 'low' | 'calm') => games.reduce(([m, b], g) => [m + g[key][0], b + g[key][1]], [0, 0])
  const [low, calm] = [sum('low'), sum('calm')]
  if (low[0] < ENOUGH / 2 || calm[0] < ENOUGH || !calm[1]) return
  return { low: low[1] / low[0], calm: calm[1] / calm[0], moves: low[0] }
}

/** Games graded the way they are now. Older grades are too different to plan from or compare. */
export const fair = (games: Studied[]) => games.filter((g) => !g.old)

export const NEED = 20 // games on each side, before they are compared…
const MOST = 50 // …and the most: more would reach too far back
export const ENOUGH_MOVES = 300 // on each side: a few very short games say little
// How far apart the two must be, in standard errors, to be more than luck: about 1 time in 20. More for one kind of
// mistake: with eight kinds to look at, one of them often moves by chance.
const CERTAIN = { all: 2, one: 2.5 }

export type Trend = 'fewer' | 'more' | 'unclear'
export interface Change { now: number; before: number; trend: Trend } // mistakes in every 100 of your moves

/** Your newest games against as many before them. `games` are newest first. Nothing until there are enough. Those
 *  graded the old way are left out, as a change in the grading would look like one in your play. */
export function changes(games: Studied[]): { span: number; all: Change; themes: ({ theme: Theme } & Change)[]; harder: number } | undefined {
  const recent = fair(games)
  const span = Math.min(MOST, Math.floor(recent.length / 2))
  if (span < NEED) return
  const [now, before] = [recent.slice(0, span), recent.slice(span, span * 2)]
  /** Mistakes per move, and how sure that is. Some games are much messier than others, so it goes by how much they
   *  differ: counting every mistake as separate luck found a change in 14 of 100 pairs of samples with none. */
  const count = (some: Studied[], theme?: Theme) => {
    const each = some.map((g) => ({ moves: PHASES.reduce((m, p) => m + g.moves[p][0], 0), bad: g.lessons.filter((l) => !theme || l.theme === theme).length }))
    const [moves, bad] = each.reduce(([m, b], g) => [m + g.moves, b + g.bad], [0, 0])
    const per = bad / moves || 0
    const spread = (each.reduce((sum, g) => sum + (g.bad - per * g.moves) ** 2, 0) * span) / (span - 1)
    return { moves, bad, per, spread }
  }
  if (count(now).moves < ENOUGH_MOVES || count(before).moves < ENOUGH_MOVES) return
  const compare = (theme?: Theme): Change => {
    const [x, y] = [count(now, theme), count(before, theme)]
    // Never surer than if both sides were alike: no mistakes at all doesn't mean none could have come.
    const usual = (x.bad + y.bad) / (x.moves + y.moves)
    const error = [x, y].reduce((sum, { moves, bad, spread }) => sum + Math.max(spread, bad, usual * moves) / moves ** 2, 0)
    const far = error && (x.per - y.per) / Math.sqrt(error)
    const bar = theme ? CERTAIN.one : CERTAIN.all
    return { now: x.per * 100, before: y.per * 100, trend: far <= -bar ? 'fewer' : far >= bar ? 'more' : 'unclear' }
  }
  // How much stronger your opponents were, by the rating beside their names.
  const strength = (some: Studied[]) => {
    const elos = some.flatMap((g) => /\((\d+)\)$/.exec(g.against)?.[1] ?? []).map(Number)
    return elos.length > some.length / 2 ? elos.reduce((x, y) => x + y, 0) / elos.length : undefined
  }
  const [late, early] = [strength(now), strength(before)]
  return {
    span,
    all: compare(),
    themes: (Object.keys(THEMES) as Theme[]).map((theme) => ({ theme, ...compare(theme) })).filter((c) => c.now || c.before),
    harder: late === undefined || early === undefined ? 0 : Math.round(late - early),
  }
}

/** Whose turn it is, for the board. */
export const turnOf = (fen: string) => parseFen(fen).unwrap().turn
