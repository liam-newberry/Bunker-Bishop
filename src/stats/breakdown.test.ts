import { describe, expect, it } from 'vitest'
import type { GameRecord } from '../types'
import { byClock, byColor, byOpening, form, score, streaks, type Entry } from './breakdown'

const entry = (won: 'win' | 'loss' | 'draw', { white = true, base = 300, accuracy = undefined as number | undefined, opening = '' } = {}): Entry => ({
  game: {
    moves: [], timeControl: { baseMs: base * 1000, incrementMs: 0 }, date: '2026.01.01',
    white: white ? 'You' : 'Bot (1500)', black: white ? 'Bot (1500)' : 'You',
    result: won === 'draw' ? '1/2-1/2' : (won === 'win') === white ? '1-0' : '0-1',
  } as GameRecord,
  summary: { accuracy, opening: opening || undefined },
})

describe('breakdown', () => {
  it('splits by color from your side', () => {
    const rows = byColor([entry('win', { white: false }), entry('loss'), entry('draw', { accuracy: 80 }), entry('win', { accuracy: 90 })])
    expect(rows).toEqual([
      { name: 'As White', win: 1, draw: 1, loss: 1, games: 3, accuracy: 85 },
      { name: 'As Black', win: 1, draw: 0, loss: 0, games: 1, accuracy: undefined },
    ])
    expect(rows.map(score)).toEqual([50, 100])
  })

  it('orders clocks from fast to slow', () => {
    expect(byClock([entry('win', { base: 0 }), entry('win', { base: 900 }), entry('win', { base: 60 })]).map((r) => r.name)).toEqual(['Bullet', 'Rapid', 'No clock'])
  })

  it('groups an opening with its variations, most played first, and skips games without one', () => {
    const list = [entry('win'), entry('win', { opening: 'Italian Game' }), entry('loss', { opening: 'Sicilian Defense: Najdorf' }), entry('win', { opening: 'Sicilian Defense, Closed' })]
    expect(byOpening(list).map((r) => [r.name, r.games])).toEqual([['Sicilian Defense', 2], ['Italian Game', 1]])
    expect(byOpening(list, 1)).toHaveLength(1)
  })

  it('finds streaks, newest game first', () => {
    expect(streaks([entry('win'), entry('loss'), entry('win'), entry('win'), entry('win')])).toEqual({ current: 1, best: 3 })
    expect(streaks([entry('win'), entry('win')])).toEqual({ current: 2, best: 2 })
    expect(streaks([])).toEqual({ current: 0, best: 0 })
  })

  it('compares form only with enough games', () => {
    const at = (accuracy: number) => entry('win', { accuracy })
    expect(form([at(90), at(80), at(60), at(70)], 2)).toEqual({ now: 85, before: 65, games: 2 })
    expect(form([at(90), entry('win'), at(60)], 2)).toEqual({ now: 75, before: undefined, games: 2 })
    expect(form([])).toEqual({ now: undefined, before: undefined, games: 0 })
  })
})
