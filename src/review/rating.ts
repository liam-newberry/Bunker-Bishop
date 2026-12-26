// The rating a side played like in one game. No DOM, no engine.
import type { GameRecord, ReviewedMove } from '../types'
import nets from './rating.json'

/** Moves past the opening that a guess needs. */
export const MIN_MOVES = 5
/** The ratings Maia is asked about. */
export const LEVELS = [1000, 1800, 2600]
/** Moves and thinking times less likely than this all count the same. */
const [RAREST, RAREST_TIME] = [1e-6, 1e-4]
/** Seconds. Slower games, and games without a clock, count as fifteen minutes. */
const [FAST, SLOW] = [30, 900]
/** Losses are counted from here on: before it, everyone knows the moves. */
const OPENING = 8

export type Ratings = Record<'white' | 'black', number | undefined>

/** The site whose ratings to follow. Games from anywhere else, and against the bots, follow Lichess, as the bots do. */
export type Scale = 'chesscom' | undefined

/** For each move, how likely players at each of LEVELS were to choose it, and to think about it that long if the game says how long. */
export interface Odds { move: number[]; time?: number[] }

/** A few weighted sums of the clues, bent by tanh. */
export interface Net { mean: number[]; spread: number[]; hidden: number[][]; bend: number[]; out: number[]; direct: number[]; base: number }

const average = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length

/** What three answers a move say: how well the middle level explains them all, and which way the others lean, per move and in all. */
function lean(odds: number[][], least: number) {
  const [low, mid, high] = LEVELS.map((_, n) => average(odds.map((o) => Math.log(Math.max(least, o[n])))))
  const [slope, curve, much] = [high - low, high + low - 2 * mid, Math.sqrt(odds.length)]
  return [mid, slope, curve, slope * much, curve * much]
}

/** `drops` are the winning chances lost by each move past the opening. */
export function clues(moves: number[][], drops: number[], seconds: number, times?: number[][]) {
  const share = (test: (drop: number) => boolean) => drops.filter(test).length / drops.length
  return [
    ...lean(moves, RAREST),
    Math.log1p(average(drops)), share((d) => d < 1), share((d) => d > 10), share((d) => d > 20),
    Math.log(moves.length / 30),
    Math.log(Math.min(SLOW, Math.max(FAST, seconds)) / 300),
    ...(times ? lean(times, RAREST_TIME) : []),
  ]
}

export function run(net: Net, x: number[]) {
  const z = x.map((v, i) => Math.max(-3, Math.min(3, (v - net.mean[i]) / net.spread[i])))
  const dot = (weights: number[]) => weights.reduce((sum, w, i) => sum + w * z[i], 0)
  return 1600 + 500 * (net.base + dot(net.direct) + net.hidden.reduce((sum, weights, n) => sum + net.out[n] * Math.tanh(net.bend[n] + dot(weights)), 0))
}

/** Asks which rating these moves, their mistakes and the time spent on them look most like. The weights come from real games: see rating.json. */
export function gameRatings(game: GameRecord, reviewed: ReviewedMove[], odds: Odds[], scale?: Scale): Ratings {
  const { baseMs, incrementMs } = game.timeControl
  const seconds = baseMs ? (baseMs + 40 * incrementMs) / 1000 : SLOW
  const rate = (side: 'white' | 'black') => {
    const mine = game.moves.flatMap((m, i) => ((m.fenBefore.split(' ')[1] === 'b') === (side === 'black') ? [i] : []))
    // Book moves say little about how well someone played.
    if (mine.filter((i) => reviewed[i].cls !== 'book').length < MIN_MOVES) return undefined
    const drops = mine.filter((i) => i >= OPENING).map((i) => reviewed[i].winDrop)
    const times = mine.flatMap((i) => (odds[i].time ? [odds[i].time!] : []))
    const timed = baseMs > 0 && times.length > mine.length / 2
    const { [timed ? 'timed' : 'untimed']: net } = nets[scale ?? 'lichess']
    const rating = run(net, clues(mine.map((i) => odds[i].move), drops.length ? drops : [0], seconds, timed ? times : undefined))
    return Math.min(3000, Math.max(100, Math.round(rating / 50) * 50))
  }
  return { white: rate('white'), black: rate('black') }
}
