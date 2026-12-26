// The name of the opening being played. No DOM.
import data from '../review/book.json'
import type { GameRecord } from '../types'

export const book = data as Record<string, string>
/** The book knows positions without their move counters. */
export const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

/** The last named opening among the first `shown` moves. `now` is the position after all of them. */
export function openingName(moves: GameRecord['moves'], shown: number, now: string): string {
  for (let i = shown; i > 0; i--) {
    const name = book[key(moves[i]?.fenBefore ?? now)]
    if (name) return name
  }
  return ''
}
