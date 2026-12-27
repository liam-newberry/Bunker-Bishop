import { describe, expect, it } from 'vitest'
import type { GameRecord, ReviewedMove } from '../types'
import { gameRatings, type Scale } from './rating'

/** `likes` is how much each move suits players at 1000, 1800 and 2600: White's, then Black's. `time` is the same for how long they thought. */
function rate(white: number[], black: number[], { drop = 5, moves = 60, baseMs = 300_000, cls = 'good', first = 'w', scale = undefined as Scale, time = undefined as number[] | undefined } = {}) {
  const other = first === 'w' ? 'b' : 'w'
  const game = {
    timeControl: { baseMs, incrementMs: 0 },
    moves: Array.from({ length: moves }, (_, i) => ({ fenBefore: `8/8/8/8/8/8/8/8 ${i % 2 ? other : first} - - 0 1` })),
  } as GameRecord
  const reviewed = game.moves.map((_, i) => ({ winDrop: i % 6 < 4 ? drop / 5 : drop * 2.6, cls }) as ReviewedMove)
  return gameRatings(game, reviewed, game.moves.map((m) => ({ move: m.fenBefore.includes(' w ') ? white : black, time })), scale)
}
const BEGINNER = [0.42, 0.33, 0.25]
const MIDDLE = [0.38, 0.42, 0.39]
const EXPERT = [0.36, 0.45, 0.5]

describe('gameRatings', () => {
  it('follows the players whose moves these look like', () => {
    const { white, black } = rate(BEGINNER, EXPERT)
    const { white: middle } = rate(MIDDLE, MIDDLE)
    expect(white).toBeLessThan(1300)
    expect(middle).toBeGreaterThan(white! + 200)
    expect(black).toBeGreaterThan(middle! + 200)
  })

  it('knows whose move is whose when Black starts', () => {
    expect(rate(BEGINNER, EXPERT, { first: 'b' })).toEqual(rate(BEGINNER, EXPERT))
  })

  it('follows the scale of the site the game is from', () => {
    const at = (scale: Scale) => rate(BEGINNER, EXPERT, { scale })
    expect(at('chesscom').white).toBeLessThan(at(undefined).white!)
    expect(at('chesscom').black).toBeGreaterThan(at('chesscom').white!)
  })

  it('counts the time spent when the game says it, and not without a clock', () => {
    const at = (time?: number[], baseMs = 300_000) => rate(MIDDLE, MIDDLE, { time, baseMs }).white!
    expect(at([0.15, 0.18, 0.21])).toBeGreaterThan(at([0.21, 0.18, 0.15]))
    expect(at([0.15, 0.18, 0.21], 0)).toBe(at(undefined, 0))
  })

  it('never rates higher for bigger mistakes', () => {
    expect(rate(MIDDLE, MIDDLE, { drop: 40 }).white).toBeLessThanOrEqual(rate(MIDDLE, MIDDLE, { drop: 1 }).white!)
  })

  it('stays in range when Maia never expected the moves', () => {
    for (const drop of [0, 100]) for (const odds of [[0, 0, 0], [1, 1, 1], [0, 1, 0]]) {
      const { white } = rate(odds, MIDDLE, { drop, time: odds })
      expect(white).toBeGreaterThanOrEqual(100)
      expect(white).toBeLessThanOrEqual(3000)
    }
  })

  it('needs a few moves outside the opening book', () => {
    expect(rate(MIDDLE, MIDDLE, { moves: 6 }).white).toBeUndefined()
    expect(rate(MIDDLE, MIDDLE, { cls: 'book' }).white).toBeUndefined()
  })

  it('counts an early blunder in a game from a position, where nobody knows the moves', () => {
    const at = (fen: string, bad: number) => {
      const game = { timeControl: { baseMs: 0, incrementMs: 0 }, moves: Array.from({ length: 20 }, (_, i) => ({ fenBefore: `${fen} ${i % 2 ? 'b' : 'w'} - - 0 1` })) } as GameRecord
      return gameRatings(game, game.moves.map((_, i) => ({ winDrop: bad >= 0 && i % 2 === 0 && i >= bad && i < bad + 8 ? 35 : 3, cls: 'good' }) as ReviewedMove), game.moves.map(() => ({ move: MIDDLE }))).white!
    }
    const [ending, usual] = ['8/8/8/8/8/8/4K3/R6k', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR']
    expect(at(ending, 0)).toBeLessThan(at(ending, -1))
    expect(at(ending, 0)).toBe(at(ending, 12))
    expect(at(usual, 0)).toBe(at(usual, -1))
  })
})
