// Reviews a game while it is being played, so that the review is nearly done when the game is.
import type { GameRecord } from '../types'
import { analyse } from './analyse'
import type { Engine, Evaluation } from './engine'

/** Stockfish takes about 400 MB, so it is let go after this long with nothing to do. */
const IDLE_MS = 120_000

export function createAhead(start: () => Engine) {
  /** What the engine said about this game's positions. Its review asks here first. */
  const known = new Map<string, Evaluation>()
  let game: GameRecord | undefined
  let depths = [0, 0]
  let engine: Engine | undefined
  let idle: ReturnType<typeof setTimeout> | undefined
  let news = false // a move the newest pass has not seen
  let running = false
  let held = 0
  let release = () => {}
  let free: Promise<void> = Promise.resolve()

  const at = (fen: string, depth: number) => `${depth} ${fen}`
  const look = async (mine: GameRecord, fen: string, depth: number) => {
    const found = known.get(at(fen, depth))
    if (found) return found
    while (held) await free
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
      if (current !== game) {
        known.clear()
        game = current
      }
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
    /** Starts no new look while this runs, so the bot has the computer to itself. */
    async hold<T>(work: () => Promise<T>): Promise<T> {
      if (!held++) free = new Promise((resolve) => (release = resolve))
      try {
        return await work()
      } finally {
        if (!--held) release()
      }
    },
    /** What the engine already said about this position during the game. */
    known: (fen: string, depth: number) => known.get(at(fen, depth)),
  }
}
