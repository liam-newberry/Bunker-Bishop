// The rating a side played like in one game. No DOM, no engine.
import type { GameRecord, ReviewedMove } from '../types'

/** Moves past the opening that a guess needs. */
export const MIN_MOVES = 5
/** The ratings Maia is asked about. */
export const LEVELS = [1000, 1800, 2600]
/** Moves less likely than this all count the same. */
const RAREST = 1e-6
/** Fifteen minutes. Slower games, and games without a clock, count as this. */
const SLOW = 900

export type Ratings = Record<'white' | 'black', number | undefined>

/** The site whose ratings to follow. Games from anywhere else, and against the bots, follow Lichess, as the bots do. */
export type Scale = 'chesscom' | undefined

/**
 * Chess.com rates each speed apart, and most players lower than Lichess does. A curve for each, through the
 * same answers from Maia, fitted on about 2,000 games (December 2026). On 2,000 others half came within 200 of
 * the player's rating; the Lichess numbers were 315 out. Rating = a + b * x + c * x², with x = (level - 1600) / 500.
 */
const CHESSCOM = { bullet: [1660, 480, 2.9], blitz: [1377, 513, 37.5], rapid: [1418, 470, 23.8] }

/**
 * Asks which rating these moves look most like. `odds[i][n]` is how likely a player rated LEVELS[n]
 * was to choose move i, by Maia. The numbers were fitted on 984 performances in rated Lichess games
 * (October 2026) and checked on 786 others: half came within 200 of the player's rating.
 */
export function gameRatings(game: GameRecord, reviewed: ReviewedMove[], odds: number[][], scale?: Scale): Ratings {
  const rate = (side: 'white' | 'black') => {
    const mine = game.moves.flatMap((m, i) => ((m.fenBefore.split(' ')[1] === 'b') === (side === 'black') ? [i] : []))
    // Book moves say little about how well someone played.
    const drops = mine.filter((i) => reviewed[i].cls !== 'book').map((i) => reviewed[i].winDrop)
    if (drops.length < MIN_MOVES) return undefined
    const [a, b, c] = LEVELS.map((_, n) => mine.reduce((sum, i) => sum + Math.log(Math.max(RAREST, odds[i][n])), 0))

    // A curve through the three answers says how well every rating in between fits. The best guess is
    // their average by fit, leaning to the middle when a short game says little.
    let [sum, total] = [0, 0]
    const fits: [number, number][] = []
    for (let elo = 200; elo <= 3000; elo += 25) {
      const x = (elo - LEVELS[1]) / (LEVELS[2] - LEVELS[1])
      const fit = b + ((c - a) / 2) * x + ((a + c) / 2 - b) * x * x
      fits.push([elo, 0.5 * fit - ((elo - 1600) / 1000) ** 2 / 2])
    }
    const top = Math.max(...fits.map(([, fit]) => fit))
    for (const [elo, fit] of fits) {
      const weight = Math.exp(fit - top)
      sum += elo * weight
      total += weight
    }

    const { baseMs, incrementMs } = game.timeControl
    if (scale === 'chesscom') {
      const long = baseMs ? (baseMs + 40 * incrementMs) / 1000 : SLOW
      const [p, q, r] = CHESSCOM[long < 180 ? 'bullet' : long < 600 ? 'blitz' : 'rapid']
      const x = (sum / total - 1600) / 500
      return Math.min(3000, Math.max(100, Math.round((p + q * x + r * x * x) / 50) * 50))
    }
    // The same play is worth more with less time to think.
    const seconds = baseMs ? Math.min(SLOW, Math.max(30, (baseMs + 40 * incrementMs) / 1000)) : SLOW
    const time = Math.log(seconds / 300)
    const guess = 532.8 + 0.6824 * (sum / total) - 117.6 * time + 52.8 * time * time

    // Maia knows people. Play worse or better than people manage is Stockfish's to judge.
    const drop = drops.reduce((x, y) => x + y, 0) / drops.length
    const hopeless = 40 * Math.max(0, drop - 12)
    const flawless = (300 * Math.max(0, 1.3 - drop)) / 1.3 * (mine.length / (mine.length + 20))
    const rating = 1600 + 1.2 * (guess - 1600) + flawless - hopeless
    return Math.min(3000, Math.max(100, Math.round(rating / 50) * 50))
  }
  return { white: rate('white'), black: rate('black') }
}
