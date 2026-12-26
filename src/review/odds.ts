import { createBot } from '../bot/bot'
import type { GameRecord, ReviewedMove } from '../types'
import { thought } from '../bot/encode'
import { LEVELS, type Odds } from './rating'
import { moveTimes } from './times'

const WORKERS = 2

/** How likely players at each of LEVELS were to choose each move of a game, and to take that long over it, by Maia. */
export function createOdds() {
  let bots: ReturnType<typeof createBot>[] = []
  return {
    async of(game: GameRecord, reviewed: ReviewedMove[] = []): Promise<Odds[]> {
      const { moves, timeControl } = game
      const spent = timeControl.baseMs ? moveTimes(game) : undefined
      bots = Array.from({ length: WORKERS }, createBot)
      const odds: Odds[] = []
      let next = 0
      await Promise.all(bots.map(async (bot) => {
        for (let i = next++; i < moves.length; i = next++) {
          const { fenBefore, uci } = moves[i]
          const before = moves.slice(Math.max(0, i - 7), i).map((move) => move.fenBefore)
          // Some games have a clock setting but no times.
          const clock = timeControl.baseMs ? { ...timeControl, leftMs: moves[i - 2]?.clockMs || timeControl.baseMs } : undefined
          const ms = spent?.[i]
          const best = reviewed[i]?.bestUci
          odds[i] = { move: [], ...(best && { best: [] }), ...(ms !== undefined && { time: [] }) }
          for (const elo of LEVELS) {
            const { probabilities, times } = await bot.move(fenBefore, elo, elo, before, clock)
            odds[i].move.push(probabilities[uci] ?? 0)
            if (best) odds[i].best!.push(probabilities[best] ?? 0)
            if (ms !== undefined) odds[i].time!.push(thought(times ?? [], ms))
          }
        }
      }))
      return odds
    },
    close: () => bots.forEach((bot) => bot.close()),
  }
}
