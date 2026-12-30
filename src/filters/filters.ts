// Narrowing and sorting the saved-games list. No DOM.
import { botOf, clockKind, mySide, outcome, type Summary } from '../saved'
import type { GameRecord } from '../types'

export interface Entry { name: string; game?: GameRecord }
export interface Filter { result: string; bot: string; color: string; time: string; sort: string }

export const ANY: Filter = { result: 'any', bot: 'any', color: 'any', time: 'any', sort: 'newest' }
/** Those that hide games. The order doesn't. */
export const HIDING = ['result', 'bot', 'color', 'time'] as const

/** What the menus offer: the value kept, then the words shown. */
export const RESULTS = [['any', 'Any result'], ['win', 'Wins'], ['draw', 'Draws'], ['loss', 'Losses'], ['unfinished', 'Unfinished']]
export const COLORS = [['any', 'Any color'], ['white', 'As White'], ['black', 'As Black']]
const TIMES = ['Bullet', 'Blitz', 'Rapid', 'Classical', 'No clock']
export const SORTS = [['newest', 'Newest first'], ['oldest', 'Oldest first'], ['best', 'Best accuracy'], ['worst', 'Worst accuracy'], ['longest', 'Longest'], ['shortest', 'Shortest']]

/** A character's name, or the bot's rating to the nearest 100: rated games are played at any number. */
const opponentOf = (game: GameRecord) => {
  const bot = botOf(game)
  return bot && (bot.name ?? String(Math.round(bot.elo / 100) * 100))
}

/** The bots you have played, as a menu: the characters, then the others, each from the lowest rating. */
export function bots(entries: Entry[]): string[][] {
  const played = new Map<string, { name?: string; elo: number }>()
  for (const { game } of entries) {
    const bot = game && botOf(game)
    if (bot && !played.has(opponentOf(game)!)) played.set(opponentOf(game)!, bot)
  }
  return [...played]
    .sort(([, a], [, b]) => Number(!a.name) - Number(!b.name) || a.elo - b.elo)
    .map(([value, { name, elo }]) => [value, name ? `${name} (${elo})` : `Bot ${value}`])
}

/** The kinds of clock you have played with, quickest first. */
export const times = (entries: Entry[]) => TIMES.filter((t) => entries.some(({ game }) => game && clockKind(game.timeControl) === t))

/** The games that fit, in order. `newestFirst` is how the list comes from disk. */
export function pick<T extends Entry>(newestFirst: T[], { result, bot, color, time, sort }: Filter, details: Record<string, Summary>): T[] {
  const fits = newestFirst.filter(({ game }) => {
    // A file that can't be read is only listed while nothing is being looked for.
    if (!game) return [result, bot, color, time].every((f) => f === 'any')
    if (bot !== 'any' && opponentOf(game) !== bot) return false
    if (color !== 'any' && mySide(game) !== color) return false
    if (time !== 'any' && clockKind(game.timeControl) !== time) return false
    return result === 'any' || (result === 'unfinished' ? game.result === '*' : outcome(game) === result)
  })
  if (sort === 'oldest') return fits.reverse()
  const measure: Record<string, (e: T) => number | undefined> = {
    best: (e) => details[e.name]?.accuracy,
    worst: (e) => details[e.name]?.accuracy,
    longest: (e) => e.game?.moves.length,
    shortest: (e) => e.game?.moves.length,
  }
  const by = measure[sort]
  if (!by) return fits
  const sign = sort === 'best' || sort === 'longest' ? -1 : 1
  // Games without that number go last either way; equal ones stay newest first.
  return fits.sort((a, b) => {
    const [x, y] = [by(a), by(b)]
    if (x === undefined || y === undefined) return Number(x === undefined) - Number(y === undefined)
    return sign * (x - y)
  })
}
