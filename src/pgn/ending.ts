// Whether a game was lost on time. Kept beside the record, which has no place for it, and in its PGN as "Termination".
import type { GameRecord } from '../types'

const timedOut = new WeakSet<GameRecord>()
export const markTimeout = (game: GameRecord) => void timedOut.add(game)
/** True only if the game says so: older saved games don't. */
export const lostOnTime = (game: GameRecord) => timedOut.has(game)

/** Lichess writes "Time forfeit", as we do, and Chess.com "Someone won on time". */
export const TIMEOUT = 'Time forfeit'
export const saysTimeout = (termination = '') => /\b(on time|time forfeit)\b/i.test(termination)
