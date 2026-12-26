import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { normalizeMove } from 'chessops/chess'
import { parseUci } from 'chessops/util'
import { position } from '../coach/facts'
import { choose, daily, FRESH, parse, run, score, solveDaily, solves, themeGroups, themeName, type Puzzle } from './puzzles'

const all = parse(readFileSync('public/puzzles.csv', 'utf8'))
const puzzle = (id: string, rating: number, ...themes: string[]): Puzzle => ({ id, rating, themes, fen: '', moves: [] })

describe('the puzzles in the app', () => {
  it('has thousands, each with a name, themes and an answer', () => {
    expect(all.length).toBeGreaterThan(30_000)
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length)
    expect(all.every((p) => p.rating > 0 && p.moves.length % 2 === 0 && p.themes.every(Boolean))).toBe(true)
  })
  it('accepts its own answers', () => {
    for (const p of all.filter((_, i) => i % 97 === 0)) {
      const pos = position(p.fen)
      for (const uci of p.moves) {
        expect(solves(pos, uci, uci)).toBe(true)
        pos.play(normalizeMove(pos, parseUci(uci)!))
      }
    }
  })
  it('has something near every rating', () => {
    for (let r = 600; r <= 2600; r += 100) expect(Math.abs(choose(all, r, new Set())!.rating - r)).toBeLessThanOrEqual(75)
  })
  it('gives one fair puzzle a day, and a new one tomorrow', () => {
    const month = Array.from({ length: 30 }, (_, i) => daily(all, 20_808 + i))
    expect(new Set(month.map((p) => p.id)).size).toBe(30)
    expect(month.every((p) => p.rating >= 1200 && p.rating < 1700)).toBe(true)
  })
})

describe('solving', () => {
  it('takes any mate, but no other move', () => {
    const pos = position('6k1/5ppp/8/8/8/8/8/RR4K1 w - - 0 1')
    expect(solves(pos, 'a1a8', 'b1b8')).toBe(true)
    expect(solves(pos, 'a1a7', 'b1b8')).toBe(false)
  })
  it('takes castling written either way', () => {
    const pos = position('4k3/8/8/8/8/8/8/4K2R w K - 0 1')
    expect(solves(pos, 'e1h1', 'e1g1')).toBe(true)
    expect(solves(pos, 'e1g1', 'e1h1')).toBe(true)
  })
  it('wants the right piece when a pawn promotes', () => {
    const pos = position('8/5P1k/8/8/8/8/8/K7 w - - 0 1')
    expect(solves(pos, 'f7f8q', 'f7f8n')).toBe(false)
    expect(solves(pos, 'f7f8n', 'f7f8n')).toBe(true)
  })
})

describe('your puzzle Elo', () => {
  it('goes up when you solve one, down when you miss, and lets go of the puzzle', () => {
    const up = score({ ...FRESH, current: 'a' }, puzzle('a', 1200), true, '2026.12.21')
    expect(up).toMatchObject({ rating: 1232, current: undefined })
    expect(score(up, puzzle('b', 1232), false, '2026.12.21').rating).toBe(1200)
  })
  it('never repeats one, and looks further away when it must', () => {
    const few = [puzzle('a', 1200, 'fork'), puzzle('b', 1900, 'pin')]
    expect(choose(few, 1200, new Set(['a']))?.id).toBe('b')
    expect(choose(few, 1200, new Set(), 'pin')?.id).toBe('b')
    expect(choose(few, 1200, new Set(['a', 'b']))).toBeUndefined()
  })
  it('counts a run', () => {
    const t = (points: 0 | 1) => ({ id: '', date: '', botElo: 0, rating: 0, score: points })
    expect(run([t(1), t(0), t(1), t(1)])).toBe(2)
    expect(run([t(1), t(1)])).toBe(2)
    expect(run([])).toBe(0)
  })
  it('counts days in a row once each, and starts over after a gap', () => {
    const one = solveDaily(FRESH, 10)
    expect(solveDaily(one, 10)).toBe(one)
    expect(solveDaily(one, 11).daily).toEqual({ day: 11, streak: 2 })
    expect(solveDaily(one, 12).daily).toEqual({ day: 12, streak: 1 })
  })
  it('names themes in plain words', () => {
    expect(['backRankMate', 'mateIn1', 'fork', 'morphysMate'].map(themeName)).toEqual(['Back rank mate', 'Mate in 1', 'Fork', 'Morphy’s mate'])
  })

  it('lists the common themes first and loses none', () => {
    const themes = ['zugzwang', 'rookEndgame', 'mateIn3', 'pin', 'endgame', 'bodenMate', 'fork', 'attraction']
    const groups = themeGroups(themes)
    expect(groups).toEqual([['Common', ['fork', 'pin']], ['More ideas', ['attraction', 'zugzwang']], ['Checkmates', ['bodenMate', 'mateIn3']], ['Endgames', ['endgame', 'rookEndgame']]])
    expect(themeGroups(['pin'])).toHaveLength(1)
  })
})
