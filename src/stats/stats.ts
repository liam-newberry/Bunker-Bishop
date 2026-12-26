// What the saved games say about you. No DOM.
import { botOf, fromStart, mySide, youMoved } from '../saved'
import type { GameRecord } from '../types'

export interface Played {
  date: string
  botElo: number
  score: 1 | 0.5 | 0
  rating: number // your estimate after this game
}

/** Finished games against the bot, oldest first, with a running Elo estimate. */
export function history(newestFirst: GameRecord[]): Played[] {
  let rating: number | undefined
  return [...newestFirst].reverse().flatMap((game) => {
    const { result, date } = game
    const bot = botOf(game)
    if (!bot || result === '*' || !youMoved(game) || !fromStart(game)) return []
    const botElo = bot.elo
    const score = result === '1/2-1/2' ? 0.5 : (result === '1-0') === (mySide(game) === 'white') ? 1 : 0
    // Start level with the first bot faced, then move as Elo does (K = 40).
    rating ??= botElo
    rating += 40 * (score - 1 / (1 + 10 ** ((botElo - rating) / 400)))
    return [{ date, botElo, score, rating: Math.round(rating) }]
  })
}

export function totals(played: Played[]) {
  return {
    games: played.length,
    wins: played.filter((p) => p.score === 1).length,
    draws: played.filter((p) => p.score === 0.5).length,
    losses: played.filter((p) => p.score === 0).length,
  }
}
