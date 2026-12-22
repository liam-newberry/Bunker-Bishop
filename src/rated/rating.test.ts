import { describe, expect, it } from 'vitest'
import { change, opponentElo, opponentName, settle, type Ledger } from './rating'

describe('rated games', () => {
  it('moves the same number of points either way against an equal', () => {
    expect(change(1500, 1500, 1, 50)).toBe(10)
    expect(change(1500, 1500, 0, 50)).toBe(-10)
    expect(change(1500, 1500, 0.5, 50)).toBe(0)
  })
  it('pays more for beating someone stronger, and costs less to lose to them', () => {
    expect(change(1500, 1600, 1, 50)).toBeGreaterThan(change(1500, 1400, 1, 50))
    expect(change(1500, 1600, 0, 50)).toBeGreaterThan(change(1500, 1400, 0, 50))
    expect(change(1500, 1600, 0.5, 50)).toBeGreaterThan(0)
  })
  it('swings more in your first games', () => {
    expect(change(1200, 1200, 1, 0)).toBe(32)
    expect(change(1200, 1200, 1, 10)).toBe(16)
  })
  it('always moves on a win or a loss, but never below 100', () => {
    expect(change(3000, 2600, 1, 99)).toBeGreaterThanOrEqual(1)
    expect(change(300, 600, 0, 99)).toBeLessThanOrEqual(-1)
    expect(change(105, 600, 0, 0)).toBeGreaterThanOrEqual(-5)
    expect(change(100, 600, 0, 0) + 0).toBe(0)
  })
  it('settles a game once', () => {
    const before: Ledger = { rating: 1200, games: [], pending: { file: 'a.pgn', opponent: 'QuietRook', botElo: 1200, date: '2026.12.21' } }
    const after = settle(before, 0)
    expect(after).toEqual({ rating: 1168, games: [{ date: '2026.12.21', botElo: 1200, opponent: 'QuietRook', score: 0, change: -32, rating: 1168 }] })
    expect(settle(after, 0)).toBe(after)
  })
  it('finds opponents near you, within what the bot can play', () => {
    for (let i = 0; i < 200; i++) expect(Math.abs(opponentElo(1500) - 1500)).toBeLessThanOrEqual(100)
    expect(opponentElo(150)).toBe(600)
    expect(opponentElo(2900)).toBe(2600)
    for (let i = 0; i < 50; i++) expect(opponentName()).toMatch(/^[A-Za-z_]+\d*$/)
  })
})
