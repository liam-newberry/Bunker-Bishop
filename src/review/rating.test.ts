import { describe, expect, it } from 'vitest'
import type { ReviewedMove } from '../types'
import { gameRating } from './rating'

const moves = (cps: number[]) => cps.map((cpWhite) => ({ cpWhite, cls: 'good' }) as ReviewedMove)

describe('gameRating', () => {
  it('rates the side that loses nothing above the side that keeps blundering', () => {
    // Black gives away 300 each turn; White gives nothing back.
    const game = moves([20, 320, 320, 620, 620, 920, 920, 1220, 1220, 1500])
    expect(gameRating(game, 'white')).toBe(3100)
    expect(gameRating(game, 'black')).toBeLessThan(800)
  })

  it('needs a few moves', () => {
    expect(gameRating(moves([20, 20]), 'white')).toBeUndefined()
  })
})
