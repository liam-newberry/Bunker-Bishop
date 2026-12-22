import { describe, expect, it } from 'vitest'
import type { ReviewedMove } from '../types'
import { fromUci } from './fixtures'
import { packReview, reviewName, unpackReview } from './store'

const game = fromUci(['e2e4', 'e7e5'])
const moves: ReviewedMove[] = [
  { cpWhite: 25, bestUci: 'e2e4', winDrop: 0, accuracy: 100, cls: 'book', opening: "King's Pawn Game" },
  { cpWhite: 20, bestUci: '', winDrop: 1.5, accuracy: 93, cls: 'excellent' },
]
const text = packReview(game, moves, 14)

describe('kept reviews', () => {
  it('come back as they were', () => expect(unpackReview(text, game, 14)).toEqual(moves))

  it('count only for the same moves, at that depth or deeper', () => {
    expect(unpackReview(text, fromUci(['e2e4', 'c7c5']))).toBeUndefined()
    expect(unpackReview(text, fromUci(['e2e4']))).toBeUndefined()
    expect(unpackReview(text, game, 16)).toBeUndefined()
    expect(reviewName(game)).not.toBe(reviewName(fromUci(['e2e4', 'c7c5'])))
    expect(reviewName(game)).toMatch(/^[0-9a-f]{16}\.json$/)
  })

  it('are ignored when damaged or tampered with', () => {
    const bad = (change: object) => packReview(game, [{ ...moves[0], ...change }, moves[1]] as ReviewedMove[], 14)
    for (const t of ['', '{}', 'null', text.slice(0, -5), bad({ cls: '<img>' }), bad({ cpWhite: null }), bad({ bestUci: '"><b' })])
      expect(unpackReview(t, game)).toBeUndefined()
  })
})
