// Finished reviews, kept so a game opens at once the next time. No files here: see library.ts.
import { getPref } from '../prefs'
import type { Evidenced } from './analyse'
import { choicesAt } from './classify'
import type { Evaluation } from './engine'
import { LEVELS, type Ratings, type Scale } from './rating'
import type { GameRecord, MoveClass, ReviewedMove } from '../types'

/** Raise this when grading changes, so old results are worked out again. */
const VERSION = 6
/** Raise this when the game rating changes. */
const RATINGS_VERSION = 6

/** How far Stockfish looks at each move, by the name shown in Settings. */
export const DEPTHS: Record<string, number> = { Normal: 12, Deep: 14, Deepest: 16 }
export const chosenDepth = () => DEPTHS[getPref('depth') ?? ''] ?? DEPTHS.Normal

const CLASSES: MoveClass[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder']

/** Everything a review depends on: where the game began, its moves, and whether it was a draw. */
const contents = (game: GameRecord) => [game.moves[0]?.fenBefore ?? '', ...game.moves.map((m) => m.uci), ...(game.result === '1/2-1/2' ? ['drawn'] : [])].join(' ')

/** A short name for a game's moves. Two games could share one, so the moves are checked too.
 *  Adapted from cyrb53 by bryc (public domain), https://github.com/bryc/code. */
export function reviewName(game: GameRecord) {
  let [a, b] = [0xdeadbeef, 0x41c6ce57]
  for (const char of contents(game)) {
    a = Math.imul(a ^ char.charCodeAt(0), 2654435761)
    b = Math.imul(b ^ char.charCodeAt(0), 1597334677)
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0')
  return `${hex(a ^ (a >>> 16))}${hex(b ^ (b >>> 13))}.json`
}

export const packReview = (game: GameRecord, moves: ReviewedMove[], depth: number) =>
  JSON.stringify({ version: VERSION, depth, game: contents(game), moves })

/** The rating leans on the times and on what the review found, so a deeper one makes a new rating. */
export const packRatings = (game: GameRecord, reviewed: ReviewedMove[], ratings: Ratings, scale?: Scale) =>
  JSON.stringify({ version: RATINGS_VERSION, scale, game: contents(game), clock: game.timeControl, spent: game.moves.map((m) => [m.clockMs, m.elapsedMs]), graded: reviewed.map((m) => [m.cls, m.bestUci, m.winDrop]), ...ratings })

/** The saved ratings, or nothing if they are damaged, old or about another game. */
export function unpackRatings(text: string, game: GameRecord, reviewed: ReviewedMove[], scale?: Scale): Ratings | undefined {
  try {
    const { white, black, finds, ...about } = JSON.parse(text)
    const { white: _w, black: _b, ...wanted } = JSON.parse(packRatings(game, reviewed, { white: 0, black: 0 }, scale))
    const fine = [white, black].every((n) => n === undefined || isNumber(n))
    const known = finds && Object.values(finds).every((f) => Array.isArray(f) && f.length === LEVELS.length && f.every(isNumber))
    if (fine && JSON.stringify(about) === JSON.stringify(wanted)) return { white, black, ...(known && { finds }) }
  } catch {
    // Damaged: worked out again.
  }
}

const isNumber = (n: unknown) => typeof n === 'number' && Number.isFinite(n)
const MOVE = /^([a-h][1-8][a-h][1-8][qrbn]?)?$/
const isLook = (e: Evaluation | undefined) =>
  e === undefined ||
  (!!e && isNumber(e.cp) && MOVE.test(e.best) && [e.second, e.mate].every((n) => n === undefined || isNumber(n)) &&
    (e.pv === undefined || (Array.isArray(e.pv) && e.pv.every((uci) => MOVE.test(uci)))))
const isMove = (m: Evidenced) =>
  !!m && CLASSES.includes(m.cls) && [m.cpWhite, m.winDrop, m.accuracy].every(isNumber) &&
  MOVE.test(m.bestUci) && isLook(m.before) && isLook(m.after) && (m.choices === undefined || (Number.isInteger(m.choices) && m.choices > 0)) && (m.opening === undefined || typeof m.opening === 'string')

/** The saved review, or nothing if it is damaged, old, too shallow or about another game. */
export function unpackReview(text: string, game: GameRecord, depth = 0): ReviewedMove[] | undefined {
  try {
    const saved = JSON.parse(text)
    const fits = saved.version === VERSION && saved.depth >= depth && saved.game === contents(game)
    if (fits && saved.moves.length === game.moves.length && saved.moves.every(isMove))
      // Reviews from before beta 5 don't say how many moves there were to choose from.
      return saved.moves.map((m: Evidenced, i: number) => ({ ...m, choices: m.choices ?? choicesAt(game.moves[i].fenBefore) }))
  } catch {
    // Damaged: review the game again.
  }
}
