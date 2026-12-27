import { describe, expect, it } from 'vitest'
import { countOf, outcome, recent, summarise, timeLabel, titleOf } from './saved'
import type { GameRecord, ReviewedMove } from './types'

const tc = { baseMs: 300_000, incrementMs: 0 }
const game = (white: string, black: string, result: GameRecord['result']): GameRecord => ({
  moves: [{ uci: 'e2e4', san: 'e4', fenBefore: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', clockMs: 0, elapsedMs: 0 }],
  timeControl: tc, white, black, result, date: '2026.01.01',
})

describe('saved game rows', () => {
  it('judges the result from your side', () => {
    expect(outcome(game('You', 'Bot (1500)', '1-0'))).toBe('win')
    expect(outcome(game('Bot (1500)', 'You', '1-0'))).toBe('loss')
    expect(outcome(game('Bot (1500)', 'You', '1/2-1/2'))).toBe('draw')
    expect(outcome(game('You', 'Bot (1500)', '*'))).toBeUndefined()
    expect(outcome(game('A', 'B', '1-0'))).toBeUndefined()
  })
  it('is called after your opponent', () => {
    expect(titleOf(game('You', 'Bot (1500)', '1-0'))).toBe('Bot (1500)')
    expect(titleOf(game('Bot Rosie (1000)', 'You', '*'))).toBe('Rosie (1000)')
    expect(titleOf(game('You', 'someone', '0-1'))).toBe('someone')
    expect(titleOf(game('A', 'B', '1-0'))).toBe('A vs B')
  })
  it('names the time control', () => {
    expect(timeLabel({ baseMs: 0, incrementMs: 0 })).toBe('No clock')
    expect(timeLabel({ baseMs: 60_000, incrementMs: 0 })).toBe('Bullet 1 min')
    expect(timeLabel({ baseMs: 300_000, incrementMs: 3000 })).toBe('Blitz 5+3')
    expect(timeLabel({ baseMs: 600_000, incrementMs: 0 })).toBe('Rapid 10 min')
    expect(timeLabel({ baseMs: 30_000, incrementMs: 0 })).toBe('Bullet 30s')
    expect(timeLabel({ baseMs: 5_400_000, incrementMs: 30_000 })).toBe('Classical 90+30')
  })
  it('averages only your moves', () => {
    const reviewed = [0, 20, 0, 40].map((winDrop) => ({ cls: winDrop ? 'blunder' : 'best', winDrop, accuracy: 100, cpWhite: 0 }) as ReviewedMove)
    expect(summarise(game('You', 'Bot (1500)', '1-0'), reviewed).accuracy).toBe(100)
    expect(summarise(game('Bot (1500)', 'You', '1-0'), reviewed).accuracy).toBeLessThan(40)
    expect(summarise(game('A', 'B', '1-0'), reviewed).accuracy).toBeUndefined()
  })
  it('counts only your grades', () => {
    const reviewed = ['blunder', 'best', 'blunder', 'blunder'].map((cls) => ({ cls }) as ReviewedMove)
    expect(countOf(game('You', 'Bot (1500)', '1-0'), reviewed, 'blunder')).toBe(2)
    expect(countOf(game('Bot (1500)', 'You', '1-0'), reviewed, 'blunder')).toBe(1)
    expect(countOf(game('A', 'B', '1-0'), reviewed, 'blunder')).toBe(0)
  })
  it('keeps the newest ten results', () => {
    const games = Array.from({ length: 12 }, () => game('You', 'Bot (1500)', '1-0'))
    expect(recent(games)).toHaveLength(10)
  })
})
