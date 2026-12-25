import { createBot } from '../bot/bot'
import type { GameRecord } from '../types'
import { LEVELS } from './rating'

const WORKERS = 2

/** How likely players at each of LEVELS were to choose each move of a game, by Maia. */
export function createOdds() {
  let bots: ReturnType<typeof createBot>[] = []
  return {
    async of({ moves }: GameRecord): Promise<number[][]> {
      bots = Array.from({ length: WORKERS }, createBot)
      const odds: number[][] = []
      let next = 0
      await Promise.all(bots.map(async (bot) => {
        for (let i = next++; i < moves.length; i = next++) {
          const { fenBefore, uci } = moves[i]
          odds[i] = []
          for (const elo of LEVELS) odds[i].push((await bot.move(fenBefore, elo, elo)).probabilities[uci] ?? 0)
        }
      }))
      return odds
    },
    close: () => bots.forEach((bot) => bot.close()),
  }
}
