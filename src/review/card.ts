// What the picture of a finished review says. Drawn by picture.ts.
import { parseFen } from 'chessops/fen'
import type { GameRecord } from '../types'
import type { Label } from './classify'
import type { Ratings } from './rating'

export interface Side { name: string; accuracy: string; rating?: number; counts: Record<string, number> }
export interface Card { headline: string; result: string; white: Side; black: Side; opening: string; grades: Label[]; note?: string }

/** From best to worst. Book and forced moves say little about how well you played. */
export const SHOWN: Label[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder']

/** `me` stands in for "You", which would mean somebody else to whoever gets the picture. */
export function cardOf(game: GameRecord, labels: Label[], accuracy: { white: string; black: string }, ratings: Ratings | undefined, opening: string, me: string): Card {
  const side = (color: 'white' | 'black'): Side => {
    const mine = labels.filter((_, i) => (game.moves[i].fenBefore.split(' ')[1] === 'w') === (color === 'white'))
    return {
      name: game[color] === 'You' ? me : game[color],
      accuracy: accuracy[color],
      rating: ratings?.[color],
      counts: Object.fromEntries(SHOWN.map((l) => [l, mine.filter((m) => m === l).length])),
    }
  }
  const [white, black] = [side('white'), side('black')]
  const winner = game.result === '1-0' ? white : game.result === '0-1' ? black : undefined
  const mate = game.moves.at(-1)?.san.endsWith('#')
  return {
    headline: winner ? `${winner.name} won${mate ? ' by checkmate' : ''}` : game.result === '1/2-1/2' ? 'Draw' : 'Unfinished game',
    result: { '1-0': '1 – 0', '0-1': '0 – 1', '1/2-1/2': '½ – ½' }[game.result as string] ?? '',
    white, black, opening, grades: SHOWN,
    note: labels.some((l) => SHOWN.includes(l)) ? undefined : 'No grades: every move was opening theory or forced.',
  }
}

/** The pieces of a position with where they stand, `x` and `y` counted from the top left of the board as it is turned. */
export function placed(fen: string, turned: boolean) {
  const { board } = parseFen(fen).unwrap()
  return [...board].map(([square, { role, color }]) => ({ role, color, ...spot(square, turned) }))
}
export const spot = (square: number, turned: boolean) => {
  const [file, rank] = [square & 7, square >> 3]
  return turned ? { x: 7 - file, y: rank } : { x: file, y: 7 - rank }
}
