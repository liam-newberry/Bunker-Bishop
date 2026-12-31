// Whether a game was lost on time. Kept beside the record, which has no place for it, and in its PGN as "Termination".
import type { GameRecord } from '../types'

const endings = new WeakMap<GameRecord, boolean>()
export const markEnding = (game: GameRecord, onTime: boolean) => void endings.set(game, onTime)
/** Nothing if the game doesn't say: older saved games don't. */
export const lostOnTime = (game: GameRecord) => endings.get(game)

/** Lichess writes "Time forfeit" and "Normal", as we do, and Chess.com "Someone won on time". */
export const termination = (onTime: boolean) => (onTime ? 'Time forfeit' : 'Normal')
export const saysTimeout = (termination: string) => /\b(on time|time forfeit)\b/i.test(termination)
