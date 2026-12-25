// Keeps the running tournament, and ties your saved games to it. No DOM.
import { botOf, mySide, outcome } from '../saved'
import type { GameRecord, TimeControl } from '../types'
import { advance, create, over, played, result, YOU, yourMatch, type Kind, type Saved, type Score } from './tournament'

export interface Files {
  read: () => Promise<Saved | undefined>
  write: (saved: Saved) => Promise<void>
  /** The saved file of this game. */
  fileOf: (game: GameRecord) => string | undefined
  /** What is saved in this file, if it is still there. */
  find: (file: string) => Promise<{ game?: GameRecord } | undefined>
  problem: (error: unknown) => void
}

const SCORE = { win: 1, draw: 0.5, loss: 0 } as const

export function createKeeper(files: Files) {
  let saved: Saved | undefined
  let live: GameRecord | undefined // your game, from its start until it is in a file
  const keep = (next: Saved) => {
    saved = next
    files.write(next).catch(files.problem)
  }
  function settle(score: Score) {
    if (!saved?.event) return
    const event = played(saved.event, score)
    live = undefined
    keep({ event, past: over(event) ? [result(event), ...saved.past] : saved.past })
  }
  /** Whether this game is the one to play now: the right bot, and the right color. */
  function fits(game: GameRecord) {
    const match = saved?.event && yourMatch(saved.event)
    const white = mySide(game) === 'white'
    return !!match && botOf(game)?.name === (white ? match.black : match.white) && (white ? match.white : match.black) === YOU
  }
  const ours = (game: GameRecord) => fits(game) && (game === live || (!!saved?.event?.file && files.fileOf(game) === saved.event.file))

  return {
    get saved() {
      return saved
    },
    ours,
    /** Loads what was kept, and settles a game that ended while no one was looking.
     *  Gives your unfinished game of this round, if you began it. */
    async refresh(): Promise<GameRecord | undefined> {
      if (!saved) {
        const found = await files.read()
        saved ??= found ?? { past: [] }
      }
      const file = saved.event?.file
      if (!file) return
      const found = await files.find(file)
      if (saved.event?.file !== file) return // settled meanwhile
      const game = found?.game
      if (!game) {
        // Deleted or damaged: it is played again.
        const { file: _, ...event } = saved.event
        keep({ ...saved, event })
      } else if (game.result === '*') return game
      else settle(SCORE[outcome(game) ?? 'loss'])
    },
    begin(kind: Kind, elo: number, control: TimeControl, date: string) {
      // A second click, or a slow first one, must not replace a tournament already begun.
      if (saved && !saved.event) keep({ ...saved, event: advance(create(kind, elo, control, date)) })
    },
    /** Leaves the tournament. It is not kept. */
    quit() {
      live = undefined // a game still on the board counts for nothing now
      if (saved) keep({ past: saved.past })
    },
    /** Your game of this round is on the board. */
    started: (game: GameRecord) => void (live = fits(game) ? game : undefined),
    /** That game was just saved. */
    kept(game: GameRecord) {
      const file = files.fileOf(game)
      if (game === live && file && saved?.event && saved.event.file !== file && yourMatch(saved.event)) keep({ ...saved, event: { ...saved.event, file } })
    },
    /** A game ended. True if it was this tournament's. */
    finished(game: GameRecord): boolean {
      if (!ours(game)) return false
      settle(SCORE[outcome(game) ?? 'loss'])
      return true
    },
  }
}
