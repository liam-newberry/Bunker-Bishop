// What you play in each position, and how it went, counted from your own games. No DOM, no files.
import { mySide, outcome } from '../saved'
import type { GameRecord } from '../types'

export interface Tally { uci: string; san: string; won: number; drawn: number; lost: number }
export type Side = 'white' | 'black'
/** By your side and the position, then by move. */
export type Index = Map<string, Map<string, Tally>>

const PLIES = 40 // after that hardly two games are alike
const key = (side: Side, fen: string) => `${side[0]} ${fen.split(' ').slice(0, 4).join(' ')}`

export function add(index: Index, game: GameRecord) {
  const side = mySide(game)
  const how = outcome(game)
  if (!side || !how) return
  const seen = new Set<string>() // a repeated position counts once a game
  for (const { fenBefore, uci, san } of game.moves.slice(0, PLIES)) {
    const at = key(side, fenBefore)
    if (seen.has(at)) continue
    seen.add(at)
    let moves = index.get(at)
    if (!moves) index.set(at, (moves = new Map()))
    let tally = moves.get(uci)
    if (!tally) moves.set(uci, (tally = { uci, san, won: 0, drawn: 0, lost: 0 }))
    tally[how === 'win' ? 'won' : how === 'draw' ? 'drawn' : 'lost']++
  }
}

export const games = (t: Tally) => t.won + t.drawn + t.lost
/** Points per game, in percent. */
export const share = (t: Tally) => Math.round((100 * (t.won + t.drawn / 2)) / games(t))

/** The moves played here in your games, the usual ones first. */
export const movesAt = (index: Index, side: Side, fen: string): Tally[] =>
  [...(index.get(key(side, fen))?.values() ?? [])].sort((a, b) => games(b) - games(a) || share(b) - share(a))

export interface Source { key: string; game: () => GameRecord }

/** Counts games a few at a time, so the app stays quick. Those counted before are not read again. */
export function createMine(sources: () => Promise<Source[]>, pause = () => new Promise<void>((done) => setTimeout(done))) {
  let index: Index = new Map()
  let counted = new Set<string>()
  let running: Promise<void> | undefined
  async function count(onStep: (done: number, total: number) => void) {
    const all = await sources()
    const here = new Set(all.map((s) => s.key))
    // Something was deleted: start over, there is no taking it back out.
    if ([...counted].some((k) => !here.has(k))) [index, counted] = [new Map(), new Set()]
    let since = Date.now()
    for (const { key, game } of all) {
      if (counted.has(key)) continue
      try {
        add(index, game())
        counted.add(key)
      } catch {
        // One that can't be read is left out, and tried again the next time.
      }
      if (Date.now() - since < 12) continue
      onStep(counted.size, all.length)
      await pause()
      since = Date.now()
    }
  }
  return {
    get size() { return counted.size },
    load(onStep: (done: number, total: number) => void = () => {}) {
      return (running ??= count(onStep).finally(() => (running = undefined)))
    },
    at: (side: Side, fen: string) => movesAt(index, side, fen),
  }
}
export type Mine = ReturnType<typeof createMine>
