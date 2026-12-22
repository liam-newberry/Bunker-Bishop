// Narrowing and sorting the saved-games list. No DOM.
import { mySide, outcome, type Summary } from '../saved'
import type { GameRecord } from '../types'

export interface Entry { name: string; game?: GameRecord }
export interface Filter { result: string; bot: string; sort: string }

export const ANY: Filter = { result: 'any', bot: 'any', sort: 'newest' }

/** What the menus offer: the value kept, then the words shown. */
export const RESULTS = [['any', 'Any result'], ['win', 'Wins'], ['draw', 'Draws'], ['loss', 'Losses'], ['unfinished', 'Unfinished']]
export const SORTS = [['newest', 'Newest first'], ['oldest', 'Oldest first'], ['best', 'Best accuracy'], ['worst', 'Worst accuracy'], ['longest', 'Longest'], ['shortest', 'Shortest']]

/** The bot's rating to the nearest 100: rated games are played at any number. */
const botOf = (game: GameRecord) => {
  const elo = /^Bot \((\d+)\)$/.exec(mySide(game) === 'white' ? game.black : game.white)?.[1]
  return elo && String(Math.round(Number(elo) / 100) * 100)
}

/** The bot ratings you have played, lowest first. */
export const bots = (entries: Entry[]) =>
  [...new Set(entries.flatMap(({ game }) => (game && botOf(game)) || []))].sort((a, b) => Number(a) - Number(b))

/** The games that fit, in order. `newestFirst` is how the list comes from disk. */
export function pick<T extends Entry>(newestFirst: T[], { result, bot, sort }: Filter, details: Record<string, Summary>): T[] {
  const fits = newestFirst.filter(({ game }) => {
    // A file that can't be read is only listed while nothing is being looked for.
    if (!game) return result === 'any' && bot === 'any'
    if (bot !== 'any' && botOf(game) !== bot) return false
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
