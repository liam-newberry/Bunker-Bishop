// Your Elo, and who you get to play. No DOM, no files.
import type { Played } from '../stats/stats'

export interface Entry extends Played { opponent: string; change: number }
/** A rated game you have moved in and not finished. `file` is where it is saved. */
export interface Pending { file: string; opponent: string; botElo: number; date: string }
export interface Ledger { rating: number; games: Entry[]; pending?: Pending }

export const START = 1200
const [LOWEST, HIGHEST] = [600, 2600] // what the bot can play at
export const playable = (elo: number) => Math.max(LOWEST, Math.min(HIGHEST, Math.round(elo)))

/** How much one game can move you: a lot at first, so you soon reach your level. */
const swing = (games: number) => (games < 10 ? 64 : games < 30 ? 32 : 20)

/** Points won or lost. Beating someone stronger earns more, and losing to them costs less. */
export function change(mine: number, theirs: number, score: Played['score'], games: number): number {
  const points = Math.round(swing(games) * (score - 1 / (1 + 10 ** ((theirs - mine) / 400))))
  // A win always earns something and a loss always costs something, down to a floor of 100.
  const fair = score === 1 ? Math.max(1, points) : score === 0 ? Math.min(-1, points) : points
  return Math.max(100 - mine, fair)
}

/** The ledger after its unfinished game ends this way. */
export function settle(ledger: Ledger, score: Played['score']): Ledger {
  const { pending, rating, games } = ledger
  if (!pending) return ledger
  const by = change(rating, pending.botElo, score, games.length)
  const entry: Entry = { date: pending.date, botElo: pending.botElo, opponent: pending.opponent, score, change: by, rating: rating + by }
  return { rating: entry.rating, games: [...games, entry] }
}

/** Usually within 50 points of you, never over 100 unless you are off the bot's scale. */
export const opponentElo = (mine: number, random = Math.random) => playable(mine + (random() + random() - 1) * 100)

const FIRST = ['Quiet', 'Lucky', 'Sleepy', 'Brave', 'Silent', 'Rapid', 'Clever', 'Lazy', 'Sneaky', 'Frozen', 'Golden', 'Hungry', 'Royal', 'Wild', 'Rusty', 'Cosmic', 'Humble', 'Stormy', 'Tiny', 'Midnight']
const SECOND = ['Rook', 'Knight', 'Bishop', 'Pawn', 'Gambit', 'Castle', 'Otter', 'Falcon', 'Badger', 'Panda', 'Wizard', 'Pirate', 'Comet', 'Walrus', 'Fox', 'Moose', 'Penguin', 'Tiger', 'Waffle', 'Pickle']

/** An invented player name. */
export function opponentName(random = Math.random): string {
  const pick = (list: string[]) => list[Math.floor(random() * list.length)]
  const name = `${pick(FIRST)}${pick(SECOND)}`
  const style = random()
  return style < 0.35 ? name : style < 0.8 ? `${name}${10 + Math.floor(random() * 90)}` : name.replace(/(?!^)([A-Z])/, '_$1').toLowerCase()
}
