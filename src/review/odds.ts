import { createBot } from '../bot/bot'
import type { GameRecord } from '../types'
import { LEVELS } from './rating'

const WORKERS = 2

/** How likely players at each of LEVELS were to choose each move of a game, by Maia. */
export function createOdds() {
  let bots: ReturnType<typeof createBot>[] = []
  return {
    async of({ moves, timeControl }: GameRecord): Promise<number[][]> {
      bots = Array.from({ length: WORKERS }, createBot)
      const odds: number[][] = []
      let next = 0
      await Promise.all(bots.map(async (bot) => {
        for (let i = next++; i < moves.length; i = next++) {
          const { fenBefore, uci } = moves[i]
          const before = moves.slice(Math.max(0, i - 7), i).map((move) => move.fenBefore)
          // Some games have a clock setting but no times.
          const clock = timeControl.baseMs ? { ...timeControl, leftMs: moves[i - 2]?.clockMs || timeControl.baseMs } : undefined
          odds[i] = []
          for (const elo of LEVELS) odds[i].push((await bot.move(fenBefore, elo, elo, before, clock)).probabilities[uci] ?? 0)
        }
      }))
      return odds
    },
    close: () => bots.forEach((bot) => bot.close()),
  }
}
