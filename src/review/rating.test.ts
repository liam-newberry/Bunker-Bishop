import { describe, expect, it } from 'vitest'
import type { GameRecord, ReviewedMove } from '../types'
import { gameRatings, type Scale } from './rating'

/** `likes` is how much each move suits players at 1000, 1800 and 2600: White's, then Black's. */
function rate(white: number[], black: number[], { drop = 5, moves = 60, baseMs = 300_000, cls = 'good', first = 'w', scale = undefined as Scale } = {}) {
  const other = first === 'w' ? 'b' : 'w'
  const game = {
    timeControl: { baseMs, incrementMs: 0 },
    moves: Array.from({ length: moves }, (_, i) => ({ fenBefore: `8/8/8/8/8/8/8/8 ${i % 2 ? other : first} - - 0 1` })),
  } as GameRecord
  const reviewed = game.moves.map(() => ({ winDrop: drop, cls }) as ReviewedMove)
  return gameRatings(game, reviewed, game.moves.map((m) => (m.fenBefore.includes(' w ') ? white : black)), scale)
}
const BEGINNER = [0.3, 0.2, 0.12]
const MIDDLE = [0.25, 0.3, 0.25]
const EXPERT = [0.15, 0.25, 0.35]

describe('gameRatings', () => {
  it('follows the players whose moves these look like', () => {
    const { white, black } = rate(BEGINNER, EXPERT)
    expect(white).toBeLessThan(1000)
    expect(black).toBeGreaterThan(2100)
    expect(rate(MIDDLE, MIDDLE).white).toBeGreaterThan(1500)
    expect(rate(MIDDLE, MIDDLE).white).toBeLessThan(2000)
  })

  it('knows whose move is whose when Black starts', () => {
    expect(rate(BEGINNER, EXPERT, { first: 'b' })).toEqual(rate(BEGINNER, EXPERT))
  })

  it('gives more for the same play in a faster game', () => {
    const at = (baseMs: number) => rate(MIDDLE, MIDDLE, { baseMs }).white!
    expect(at(60_000)).toBeGreaterThan(at(300_000))
    expect(at(300_000)).toBeGreaterThan(at(900_000))
    expect(at(0)).toBe(at(900_000)) // no clock
  })

  it('rates lower on the Chess.com scale, and each speed apart', () => {
    const at = (white: number[], baseMs: number) => rate(white, MIDDLE, { baseMs, scale: 'chesscom' }).white!
    expect(at(BEGINNER, 300_000)).toBeLessThan(rate(BEGINNER, MIDDLE).white!)
    expect(at(EXPERT, 300_000)).toBeGreaterThan(at(MIDDLE, 300_000))
    expect(at(MIDDLE, 60_000)).toBeGreaterThan(at(MIDDLE, 300_000))
  })

  it('goes far down for hanging everything, and up for flawless play', () => {
    expect(rate(MIDDLE, MIDDLE, { drop: 40 }).white).toBeLessThan(800)
    expect(rate(EXPERT, EXPERT, { drop: 0 }).white).toBeGreaterThan(rate(EXPERT, EXPERT).white!)
  })

  it('stays in range when Maia never expected the moves', () => {
    const { white } = rate([0, 0, 0], MIDDLE, { drop: 60 })
    expect(white).toBeGreaterThanOrEqual(100)
  })

  it('needs a few moves outside the opening book', () => {
    expect(rate(MIDDLE, MIDDLE, { moves: 6 }).white).toBeUndefined()
    expect(rate(MIDDLE, MIDDLE, { cls: 'book' }).white).toBeUndefined()
  })
})
