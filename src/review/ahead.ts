// Reviews a game while it is being played, so that the review is nearly done when the game is.
import type { GameRecord } from '../types'
import { analyse } from './analyse'
import type { Engine, Evaluation } from './engine'
import { createGate, type Gate } from './gate'

/** Stockfish takes about 400 MB, so it is let go after this long with nothing to do. */
const IDLE_MS = 120_000

/** Whether these are the same moves from the same start: a saved game is another copy of the one played. */
const same = (a: GameRecord, b: GameRecord) =>
  a === b || (a.moves.length === b.moves.length && a.moves[0]?.fenBefore === b.moves[0]?.fenBefore && a.moves.every((m, i) => m.uci === b.moves[i].uci))

/** Starts no look while the bot thinks, so the bot has the computer to itself. */
export function createAhead(start: () => Engine, bot: Gate = createGate()) {
  /** What the engine said about the positions of `about`. The review of that game asks here first. */
  const known = new Map<string, Evaluation>()
  let about: GameRecord | undefined
  const reviews = createGate()
  let game: GameRecord | undefined
  let depths = [0, 0]
  let engine: Engine | undefined
  let idle: ReturnType<typeof setTimeout> | undefined
  let news = false // a move the newest pass has not seen
  let running = false

  const at = (fen: string, depth: number) => `${depth} ${fen}`
  const look = async (mine: GameRecord, fen: string, depth: number) => {
    const found = known.get(at(fen, depth))
    if (found) return found
    while (bot.held || reviews.held) await Promise.all([bot.open(), reviews.open()])
    if (game !== mine) throw new Error('That game is no longer followed')
    const fresh = await (engine ??= start()).evaluate(fen, depth)
    if (game === mine) known.set(at(fen, depth), fresh)
    return fresh
  }

  async function run() {
    if (running) return
    running = true
    clearTimeout(idle)
    try {
      while (news && game) {
        news = false
        // The game so far. What is known already costs nothing, so each pass looks only at what is new.
        const [mine, [quick, deep]] = [game, depths]
        await analyse({ ...mine, moves: [...mine.moves] }, { evaluate: (fen, deeper) => look(mine, fen, deeper ? Math.max(deeper, deep) : quick) }, () => {})
      }
    } catch {
      // Stopped, or the engine broke. The review after the game does what is missing, and says what is wrong.
      rest()
    } finally {
      running = false
      if (news && game) void run() // another game began while this one was being let go
      else idle = setTimeout(rest, IDLE_MS)
    }
  }
  function rest() {
    clearTimeout(idle)
    engine?.close()
    engine = undefined
  }

  return {
    /** Call after each move. `quick` and `deep` are how far the review will look. */
    follow(current: GameRecord, quick: number, deep: number) {
      if (current !== about) known.clear()
      game = about = current
      depths = [quick, deep]
      news = true
      void run()
    },
    /** The game is over or no longer followed. What is known stays, for its review. */
    stop() {
      news = false
      game = undefined
      rest()
    },
    /** Makes room for a review's engines: this one is let go, and goes on afterwards. */
    async aside<T>(review: () => Promise<T>): Promise<T> {
      const due = running
      rest()
      try {
        return await reviews.hold(review)
      } finally {
        if (due && game) {
          news = true
          void run()
        }
      }
    },
    /** What was found while this very game was played. Another game's answers would change its labels. */
    found(reviewed: GameRecord) {
      const mine = about && same(about, reviewed) ? about : undefined
      // Another game may begin while the review runs.
      return (fen: string, depth: number) => (mine && mine === about ? known.get(at(fen, depth)) : undefined)
    },
  }
}
