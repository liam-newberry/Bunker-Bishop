// What the saved-games list shows about a game. No DOM.
import { INITIAL_BOARD_FEN } from 'chessops/fen'
import { gameAccuracy } from './review/accuracy'
import { phaseGrades } from './review/phases'
import type { GameRecord, MoveClass, ReviewedMove, TimeControl } from './types'

export type Outcome = 'win' | 'loss' | 'draw'
/** `scale` says how accuracy was worked out: missing is a plain average, 2 the first match to Chess.com's, 3 the one learned from it.
 *  `best` is the highest it has been, if that is higher, so a new way of working it out can't take away what you earned.
 *  `grades` has your grade for each part of the game by its label, without those that had nothing to judge. */
export interface Summary { accuracy?: number; opening?: string; scale?: 2 | 3; best?: number; grades?: Record<string, MoveClass>; graded?: number }

/** Raise this when the grades of phases.ts change, so those of old games are worked out again. */
export const GRADING = 1

/** Whether a summary was made the way they are now. */
export const upToDate = (summary: Summary) => summary.scale === 3 && summary.graded === GRADING

/** Whether a game began at the usual start. Games from a position don't count in your results. */
export const fromStart = ({ moves }: GameRecord) => !moves[0]?.fenBefore || moves[0].fenBefore.startsWith(INITIAL_BOARD_FEN)

/** Which side you played (the saved name is "You"), or nothing for an imported game. */
export const mySide = ({ white, black }: GameRecord) => (white === 'You' ? 'white' : black === 'You' ? 'black' : undefined)

/** The bot you played, from its saved name: "Bot (1500)", or "Bot Rosie (1000)" for a named one.
 *  Nothing for imported games. Players on the chess sites can't have a space in their names. */
export function botOf(game: GameRecord): { name?: string; elo: number } | undefined {
  const side = mySide(game)
  const bot = side && /^Bot (?:([A-Z][a-z]+) )?\((\d+)\)$/.exec(side === 'white' ? game.black : game.white)
  return bot ? { name: bot[1], elo: Number(bot[2]) } : undefined
}

/** Whether you made a move in it. A game left before that says nothing about you. */
export const youMoved = (game: GameRecord) => game.moves.some((m) => m.fenBefore.split(' ')[1] === (mySide(game) === 'black' ? 'b' : 'w'))

/** How a finished game went for you. */
export function outcome(game: GameRecord): Outcome | undefined {
  const side = mySide(game)
  if (!side || game.result === '*') return
  if (game.result === '1/2-1/2') return 'draw'
  return (game.result === '1-0') === (side === 'white') ? 'win' : 'loss'
}

/** What a game is called in the list: who you played, or both names for an imported game. */
export function titleOf(game: GameRecord) {
  const side = mySide(game)
  if (!side) return `${game.white} vs ${game.black}`
  const bot = botOf(game)
  return bot ? `${bot.name ?? 'Bot'} (${bot.elo})` : side === 'white' ? game.black : game.white
}

/** The usual family name of a clock, from how long a 40-move game would last. */
export function clockKind({ baseMs, incrementMs }: TimeControl) {
  if (!baseMs && !incrementMs) return 'No clock'
  const seconds = (baseMs + 40 * incrementMs) / 1000
  return seconds < 180 ? 'Bullet' : seconds < 480 ? 'Blitz' : seconds < 1500 ? 'Rapid' : 'Classical'
}

/** For example "Blitz 5+3", or "No clock". */
export function timeLabel(control: TimeControl) {
  const { baseMs, incrementMs } = control
  if (!baseMs && !incrementMs) return 'No clock'
  const seconds = baseMs / 1000
  const base = seconds % 60 === 0 ? `${seconds / 60}` : `${Math.round(seconds)}s`
  return `${clockKind(control)} ${incrementMs ? `${base}+${incrementMs / 1000}` : base === `${seconds / 60}` ? `${base} min` : base}`
}

/** Which half of a game's moves is yours: 0 for the first, the third and so on. Nothing for an imported game. */
function myParity(game: GameRecord) {
  const side = mySide(game)
  return side && ((side === 'white') === (game.moves[0]?.fenBefore.split(' ')[1] === 'b') ? 1 : 0)
}

/** The numbers of your moves in this game. */
export const myPlies = (game: GameRecord) => game.moves.flatMap((_, i) => (i % 2 === myParity(game) ? [i] : []))

/** Your own moves in a review. */
const myMoves = (game: GameRecord, reviewed: ReviewedMove[]) => reviewed.filter((_, i) => i % 2 === myParity(game))

/** Your accuracy, your grades and the opening reached, from a review. */
export function summarise(game: GameRecord, reviewed: ReviewedMove[]): Summary {
  const opening = reviewed.map((m) => m.opening).filter(Boolean).pop()
  const mine = myMoves(game, reviewed)
  // Playing from a book says nothing about you, though it is 100% right.
  const accuracy = mine.some((m) => m.cls !== 'book') ? Math.round(gameAccuracy(mine) * 10) / 10 : undefined
  const side = mySide(game)
  const grades = side && Object.fromEntries(phaseGrades(reviewed, game, side, myParity(game)!).flatMap(({ label, cls }) => (cls ? [[label, cls]] : [])))
  return { accuracy, opening, scale: 3, ...(grades && { grades }), graded: GRADING }
}

/** A game's new summary in place of its old one. */
export function renewed(old: Summary | undefined, now: Summary): Summary {
  const best = Math.max(old?.best ?? 0, old?.accuracy ?? 0)
  return { ...now, ...(best > (now.accuracy ?? 0) && { best }) }
}

/** What awards go by. */
export const earnedAccuracy = (summary?: Summary) => summary?.best ?? summary?.accuracy ?? 0

/** Wins, draws and losses of the newest games, newest first. */
export const recent = (newestFirst: GameRecord[], count = 10) =>
  newestFirst.flatMap((g) => (fromStart(g) && outcome(g)) || []).slice(0, count)
