// Goes through your games in the background: reviews each one, then works out what went wrong.
import { keepReview, listGames, marked, savedReview } from '../library'
import { listAccounts, readGames } from '../online/store'
import { playedBy, rated, toRecord, type Account, type OnlineGame } from '../online/sites'
import { createLive } from '../review/live'
import { createReview } from '../review/review'
import { DEPTHS } from '../review/store'
import { youMoved } from '../saved'
import type { GameRecord, ReviewedMove } from '../types'
import { rival, study } from './lessons'
import { update } from './store'

export interface Source { key: string; against: string; at: string; game: () => GameRecord }

export const onlineKey = (account: Account, game: OnlineGame, side: string) => `${account.site}:${game.id}:${side}`

/** Your finished games, newest first: those against the bot, and those downloaded. */
export async function sources(saved = listGames()): Promise<Source[]> {
  const coached = await marked('coached') // hints would hide your mistakes
  const here = (await saved).flatMap(({ name, game }) =>
    game && game.result !== '*' && youMoved(game) && !coached.has(name) ? [{ key: `bot:${name}`, against: rival(game), at: game.date, game: () => game }] : [],
  )
  const online: Source[] = []
  for (const account of await listAccounts())
    for (const g of await readGames(account)) {
      const side = playedBy(g, account.user)
      if (!side) continue
      // Named by side too: with both players' accounts here, one game has two sides to learn from.
      const key = onlineKey(account, g, side)
      const [name, elo] = side === 'white' ? [g.black, g.blackElo] : [g.white, g.whiteElo]
      online.push({ key, against: rated(name, elo), at: new Date(g.at).toISOString().slice(0, 10).replaceAll('-', '.'), game: () => toRecord(g, account.user) })
    }
  return [...here, ...online].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

/** A game that was studied before got a deeper review: its lessons follow the new grades. */
export const restudy = (key: string, game: GameRecord, reviewed: ReviewedMove[]) =>
  update(key, async (old) => {
    if (!old) return
    const live = createLive()
    try {
      return await study(game, reviewed, live.evaluate)
    } finally {
      live.close()
    }
  })

export interface Job { done: number; total: number; stop: () => void }

/** Studies these games one by one. Each is kept as soon as it is done. */
export async function run(todo: Source[], stopped: AbortSignal, onStep: (done: number, share: number) => void): Promise<string[]> {
  const { review, cancel } = createReview(undefined, true)
  const live = createLive()
  const problems: string[] = []
  stopped.addEventListener('abort', () => (cancel(), live.close()))
  for (const [i, source] of todo.entries()) {
    if (stopped.aborted) break
    onStep(i, 0)
    try {
      const game = source.game()
      let reviewed = await savedReview(game)
      if (stopped.aborted) break
      if (!reviewed) {
        reviewed = await review(game, (done, total) => stopped.aborted || onStep(i, done / total))
        await keepReview(game, reviewed, DEPTHS.Normal, source.key.startsWith('bot:') ? source.key.slice(4) : undefined)
      }
      const found = await study(game, reviewed, live.evaluate)
      if (stopped.aborted) break
      await update(source.key, async () => found)
    } catch (error) {
      if (!stopped.aborted) problems.push(error instanceof Error ? error.message : String(error))
    }
  }
  live.close()
  return problems
}
