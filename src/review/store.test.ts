import { describe, expect, it } from 'vitest'
import type { Evidenced } from './analyse'
import type { ReviewedMove } from '../types'
import { fromUci } from './fixtures'
import { packRatings, packReview, reviewName, unpackRatings, unpackReview } from './store'

const game = fromUci(['e2e4', 'e7e5'])
const moves: Evidenced[] = [
  { cpWhite: 25, bestUci: 'e2e4', winDrop: 0, accuracy: 100, cls: 'book', choices: 20, opening: "King's Pawn Game" },
  { cpWhite: 20, bestUci: '', winDrop: 1.5, accuracy: 93, cls: 'excellent', choices: 20 },
]
const text = packReview(game, moves, 14)

describe('kept reviews', () => {
  it('come back as they were', () => expect(unpackReview(text, game, 14)).toEqual(moves))

  it('from beta 4 are told how many moves there were to choose from', () =>
    expect(unpackReview(packReview(game, moves.map(({ choices: _, ...m }) => m), 14), game)).toEqual(moves))

  it('keep what each grade was based on, and drop it if it was tampered with', () => {
    const look = { cp: 20, best: 'e2e4', second: 10, pv: ['e2e4', 'e7e5'] }
    const seen = (before: object) => unpackReview(packReview(game, [{ ...moves[0], before }, moves[1]] as ReviewedMove[], 14), game)
    expect(seen(look)?.[0]).toEqual({ ...moves[0], before: look })
    for (const bad of [{ cp: 'x', best: '' }, { ...look, best: '<b>' }, { ...look, pv: [1] }]) expect(seen(bad)).toBeUndefined()
  })

  it('count only for the same moves, at that depth or deeper', () => {
    expect(unpackReview(text, fromUci(['e2e4', 'c7c5']))).toBeUndefined()
    expect(unpackReview(text, fromUci(['e2e4']))).toBeUndefined()
    expect(unpackReview(text, game, 16)).toBeUndefined()
    expect(reviewName(game)).not.toBe(reviewName(fromUci(['e2e4', 'c7c5'])))
    expect(reviewName(game)).toMatch(/^[0-9a-f]{16}\.json$/)
  })

  it('tell a draw from the same moves without one', () => {
    const drawn = { ...game, result: '1/2-1/2' as const }
    expect(unpackReview(packReview(drawn, moves, 14), game)).toBeUndefined()
    expect(unpackReview(text, drawn)).toBeUndefined()
    expect(unpackReview(text.replace('"version":6', '"version":5'), game)).toBeUndefined() // graded by older rules
  })

  it('are ignored when damaged or tampered with', () => {
    const bad = (change: object) => packReview(game, [{ ...moves[0], ...change }, moves[1]] as ReviewedMove[], 14)
    for (const t of ['', '{}', 'null', text.slice(0, -5), bad({ cls: '<img>' }), bad({ cpWhite: null }), bad({ bestUci: '"><b' }), bad({ choices: -1 }), bad({ choices: 0 }), bad({ choices: 2.5 })])
      expect(unpackReview(t, game)).toBeUndefined()
  })
})

describe('kept game ratings', () => {
  it('come back for the same game only', () => {
    const kept = packRatings(game, moves, { white: 1500, black: undefined })
    expect(unpackRatings(kept, game, moves)).toEqual({ white: 1500, black: undefined })
    expect(unpackRatings(kept, game, [moves[0], { ...moves[1], winDrop: 9 }])).toBeUndefined() // a deeper review
    expect(unpackRatings(kept, game, [moves[0], { ...moves[1], winDrop: 1.51 }])).toBeUndefined()
    for (const change of [{ bestUci: 'c7c5' }, { cls: 'good' as const }]) expect(unpackRatings(kept, game, [moves[0], { ...moves[1], ...change }])).toBeUndefined()
    for (const change of [{ elapsedMs: 9000 }, { clockMs: 9000 }]) expect(unpackRatings(kept, { ...game, moves: [{ ...game.moves[0], ...change }, game.moves[1]] }, moves)).toBeUndefined()
    expect(unpackRatings(kept, fromUci(['e2e4']), moves)).toBeUndefined()
    expect(unpackRatings(kept, game, moves, 'chesscom')).toBeUndefined() // the other scale
    expect(unpackRatings(kept, { ...game, timeControl: { baseMs: 60_000, incrementMs: 0 } }, moves)).toBeUndefined()
    for (const bad of ['', 'null', '{}', kept.replace('1500', '"<b>"')]) expect(unpackRatings(bad, game, moves)).toBeUndefined()
  })
})
