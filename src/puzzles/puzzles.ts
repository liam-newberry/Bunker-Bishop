// Puzzles from Lichess: which one comes next, what counts as solving it, and your puzzle Elo. No DOM.
import { normalizeMove, type Chess } from 'chessops/chess'
import { makeUci, parseUci } from 'chessops/util'
import { change } from '../rated/rating'
import type { Played } from '../stats/stats'

/** `fen` is before the other side's move, which comes first in `moves`. */
export interface Puzzle { id: string; fen: string; moves: string[]; rating: number; themes: string[] }
/** A rated try. `botElo` is the puzzle's rating, so the Stats chart can draw it. */
export interface Try extends Played { id: string }
export interface Daily { day: number; streak: number }
/** `current` is the rated puzzle you were given, so leaving can't swap it for another. `rush` has your best runs. */
export interface Saved { rating: number; tries: Try[]; current?: string; daily?: Daily; rush?: Record<string, number> }

export const FRESH: Saved = { rating: 1200, tries: [] }

/** Reads the file made by scripts/build-puzzles.mjs. */
export function parse(text: string): Puzzle[] {
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&*+-./:;<=>?@^_~'
  const [names, ...rows] = text.trim().split('\n')
  const themes = names.split(',')
  return rows.map((row) => {
    const [id, fen, moves, rating, letters] = row.split(',')
    return { id, fen: `${fen} 0 1`, moves: moves.split(' '), rating: Number(rating), themes: [...letters].map((l) => themes[LETTERS.indexOf(l)]) }
  })
}

const NAMES: Record<string, string> = {
  attackingF2F7: 'Attack on f2 or f7', xRayAttack: 'X-ray attack', queenRookEndgame: 'Queen and rook endgame',
  collinearMove: 'Move along the line', capturingDefender: 'Capture the defender', intermezzo: 'In-between move', underPromotion: 'Underpromotion',
  anastasiaMate: 'Anastasia’s mate', bodenMate: 'Boden’s mate', morphysMate: 'Morphy’s mate', pillsburysMate: 'Pillsbury’s mate',
}
/** For example "Back rank mate". */
export const themeName = (theme: string) => {
  if (NAMES[theme]) return NAMES[theme]
  const words = theme.replace(/([A-Z]|\d+)/g, ' $1').toLowerCase()
  return words[0].toUpperCase() + words.slice(1)
}

/** The ones to learn first, in that order. */
const COMMON = ['fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece', 'mateIn1', 'mateIn2', 'backRankMate', 'deflection', 'sacrifice']

/** For the list of themes: the common ones, then the rest by kind and name. */
export function themeGroups(themes: string[]): [title: string, themes: string[]][] {
  const kind = (t: string) => (COMMON.includes(t) ? 'Common' : /mate/i.test(t) ? 'Checkmates' : /endgame/i.test(t) ? 'Endgames' : 'More ideas')
  const byName = [...themes].sort((a, b) => COMMON.indexOf(a) - COMMON.indexOf(b) || themeName(a).localeCompare(themeName(b), 'en', { numeric: true }))
  return ['Common', 'More ideas', 'Checkmates', 'Endgames'].map((title): [string, string[]] => [title, byName.filter((t) => kind(t) === title)]).filter(([, list]) => list.length)
}

/** One you have not had, as near your rating as there is. */
export function choose(all: Puzzle[], rating: number, had: Set<string>, theme?: string, random = Math.random): Puzzle | undefined {
  const left = all.filter((p) => !had.has(p.id) && (!theme || p.themes.includes(theme)))
  if (!left.length) return
  for (let reach = 75; ; reach *= 2) {
    const near = left.filter((p) => Math.abs(p.rating - rating) <= reach)
    if (near.length) return near[Math.floor(random() * near.length)]
  }
}

/** The same puzzle for everyone all day: neither trivial nor brutal. */
export function daily(all: Puzzle[], day: number): Puzzle {
  const fit = all.filter((p) => p.rating >= 1200 && p.rating < 1700)
  return fit[(day * 7919) % fit.length] // a prime step, so days in a row are far apart
}

/** Whether a move solves this step. Any mate will do, as on Lichess. */
export function solves(pos: Chess, uci: string, wanted: string): boolean {
  const same = (u: string) => makeUci(normalizeMove(pos, parseUci(u)!)) // castling is written two ways
  if (same(uci) === same(wanted)) return true
  const next = pos.clone()
  next.play(normalizeMove(pos, parseUci(uci)!))
  return next.isCheckmate()
}

/** Counts a rated try. Only the first wrong move, hint or finish of a puzzle does. */
export function score(saved: Saved, puzzle: Puzzle, solved: boolean, date: string): Saved {
  const points = solved ? 1 : 0
  const rating = saved.rating + change(saved.rating, puzzle.rating, points, saved.tries.length)
  return { ...saved, rating, current: undefined, tries: [...saved.tries, { id: puzzle.id, date, botElo: puzzle.rating, score: points, rating }] }
}

/** Solved in a row, up to now. */
export const run = (tries: Try[]) => tries.length - 1 - tries.map((t) => t.score).lastIndexOf(0)

export const solveDaily = (saved: Saved, day: number): Saved =>
  saved.daily?.day === day ? saved : { ...saved, daily: { day, streak: saved.daily?.day === day - 1 ? saved.daily.streak + 1 : 1 } }
