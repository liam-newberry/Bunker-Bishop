// Keeps your Elo as rated games are played. No DOM.
import type { GameRecord } from '../types'
import { outcome } from '../saved'
import { clockOf, playable, settle, START, type Entry, type Ledger, type Pending } from './rating'

export interface Files {
  read: () => Promise<Ledger | undefined>
  write: (ledger: Ledger) => Promise<void>
  /** The saved file of this game. */
  fileOf: (game: GameRecord) => string | undefined
  /** What is saved in this file, if it is still there. No game if it is damaged. Throws if it can't be read just now. */
  find: (file: string) => Promise<{ game?: GameRecord } | undefined>
  /** Your rating as estimated from casual games, to start from. */
  estimate: () => Promise<number | undefined>
  problem: (error: unknown) => void
}

const SCORE = { win: 1, draw: 0.5, loss: 0 } as const

export function createRated(files: Files) {
  let ledger: Ledger | undefined
  let sure: Pending | undefined // the unfinished game, once it is known to be unfinished still
  const keep = (next: Ledger) => {
    ledger = next
    files.write(next).catch(files.problem)
  }
  function end(score: Entry['score']): Entry | undefined {
    if (!ledger?.pending) return
    if (ledger.pending.idle) return cancel()
    keep(settle(ledger, score))
    return ledger.games[ledger.games.length - 1]
  }

  /** Nobody wins or loses. */
  function cancel(): undefined {
    if (ledger?.pending) keep({ rating: ledger.rating, games: ledger.games })
  }
  /** Changes the unfinished game's entry, which stays the same game. */
  function mark(change: Partial<Pending>) {
    sure = { ...ledger!.pending!, ...change }
    ledger = { ...ledger!, pending: sure }
    return files.write(ledger)
  }
  const fresh = () => !ledger?.games.length && !ledger?.pending

  return {
    get ledger() {
      return ledger
    },
    /** Loads the rating, and settles a game that ended while no one was looking.
     *  Not while a rated game is being played. */
    async refresh() {
      if (!ledger) {
        const saved = await files.read()
        ledger ??= saved
      }
      // Until the first rated game, the start follows your casual results.
      if (fresh()) {
        const rating = playable((await files.estimate()) ?? START)
        if (fresh()) ledger = { rating, games: [] }
      }
      const pending = ledger?.pending
      if (!pending) return
      const found = await files.find(pending.file)
      if (ledger?.pending !== pending) return // settled meanwhile
      const game = found?.game
      // Never saved, or damaged: that is the disk's fault, not a loss. See `deleted`.
      if (!game) pending.deleted ? end(0) : cancel()
      else if (game.result !== '*') end(SCORE[outcome(game) ?? 'loss'])
      else if (pending.deleted) await mark({ deleted: undefined }) // it was not deleted after all
      else sure = pending
    },
    /** There is an unfinished game, and it is not known whether it ended. Then it can't be given up either. */
    get unsure() {
      return !!ledger?.pending && ledger.pending !== sure
    },
    /** Call after every move. From your first one on, the game counts. */
    moved(game: GameRecord, opponent: string, botElo: number) {
      const file = files.fileOf(game)
      const mine = game.white === 'You' ? 'w' : 'b'
      if (!ledger || !file || (ledger.pending && !(ledger.pending.idle && ledger.pending.file === file))) return
      const idle = !game.moves.some((m) => m.fenBefore.split(' ')[1] === mine)
      if (idle && ledger.pending) return
      sure = { file, opponent, botElo, date: game.date, clock: clockOf(game.timeControl), ...(idle && { idle }) }
      keep({ ...ledger, pending: sure })
    },
    /** The rating change, or nothing if you never moved. */
    finished: (game: GameRecord) => end(SCORE[outcome(game) ?? 'loss']),
    /** Call before deleting a saved game. If it throws, don't. */
    async deleting(file: string) {
      if (ledger?.pending?.file !== file) return
      await mark({ deleted: true }).catch((error) => {
        if (ledger?.pending?.file === file) void mark({ deleted: undefined }).catch(() => {})
        throw error
      })
    },
    /** It could not be deleted. */
    async kept(file: string) {
      if (ledger?.pending?.file === file) await mark({ deleted: undefined })
    },
    /** You deleted this saved game. If it was the unfinished rated one, that is a loss. */
    deleted: (file: string) => (ledger?.pending?.file === file ? end(0) : undefined),
    /** You began something else instead. */
    forfeit: () => end(0),
    /** The bot broke. */
    cancel,
    /** The unfinished rated game, if it is in this file. */
    pendingIn: (file: string): Pending | undefined => (ledger?.pending?.file === file ? ledger.pending : undefined),
    /** Who you were playing, if this saved game is the unfinished rated one. */
    pendingFor: (game: GameRecord): Pending | undefined => (ledger?.pending?.file === files.fileOf(game) ? ledger?.pending : undefined),
  }
}
export type Rated = ReturnType<typeof createRated>
