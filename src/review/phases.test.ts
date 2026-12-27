import { describe, expect, it } from 'vitest'
import { phaseGrades, phaseOf } from './phases'
import type { GameRecord, MoveClass, ReviewedMove } from '../types'

const move = (cls: MoveClass, accuracy = 95, cpWhite = 0): ReviewedMove => ({ cls, accuracy, cpWhite, bestUci: '', winDrop: 0 })
const game = (n: number, baseMs = 300_000, clock = 200_000): GameRecord => ({
  moves: Array.from({ length: n }, () => ({ uci: '', san: '', fenBefore: '', clockMs: clock, elapsedMs: 0 })),
  timeControl: { baseMs, incrementMs: 0 }, white: 'You', black: 'Bot (1500)', result: '1-0', date: '',
})
const grade = (list: ReturnType<typeof phaseGrades>, label: string) => list.find((g) => g.label === label)!

describe('phase grades', () => {
  it('rates a clean game as top, with nothing to judge for tactics', () => {
    const reviewed = Array.from({ length: 30 }, () => move('best'))
    const grades = phaseGrades(reviewed, game(30), 'white', 0)
    expect(grade(grades, 'Openings').cls).toBe('great')
    expect(grade(grades, 'Blunders').cls).toBe('great')
    expect(grade(grades, 'Tactics').cls).toBeUndefined()
    expect(grade(grades, 'Conversion').cls).toBeUndefined()
    expect(grade(grades, 'Clock').cls).toBe('great')
  })
  it('counts only your moves, and punishes blunders', () => {
    const reviewed = Array.from({ length: 30 }, (_, i) => (i % 2 ? move('blunder', 5) : move('best')))
    expect(grade(phaseGrades(reviewed, game(30), 'white', 0), 'Blunders').cls).toBe('great')
    expect(grade(phaseGrades(reviewed, game(30), 'black', 1), 'Blunders').cls).toBe('blunder')
  })
  it('judges tactics by chances found', () => {
    const reviewed = [move('great'), move('best'), move('miss'), move('best'), move('great'), move('best')]
    const t = grade(phaseGrades(reviewed, game(6), 'white', 0), 'Tactics')
    expect(t.note).toBe('Found 2 of 3 tactical chances')
  })
  it('judges conversion only after being ahead', () => {
    const reviewed = Array.from({ length: 12 }, (_, i) => move(i % 2 ? 'best' : 'mistake', i % 2 ? 95 : 30, 400))
    expect(grade(phaseGrades(reviewed, game(12), 'white', 0), 'Conversion').cls).toBe('blunder')
  })
  it('says when you were ahead too briefly to judge', () => {
    const reviewed = Array.from({ length: 12 }, (_, i) => move('best', 95, i === 1 ? 400 : 0))
    expect(grade(phaseGrades(reviewed, game(12), 'white', 0), 'Conversion').note).toBe('Too few moves while ahead')
  })
  it('does not take a missing clock for time trouble', () => {
    const g = game(12)
    g.moves.forEach((m, i) => i > 5 && (m.clockMs = 0))
    expect(grade(phaseGrades(Array.from({ length: 12 }, () => move('best')), g, 'white', 0), 'Clock').note).toBe('0% of moves in time trouble')
  })
  it('knows a game can begin in the endgame or the middle game', () => {
    expect(phaseOf('4k3/8/8/8/8/8/8/3QK3 w - - 0 1', 0)).toBe('endgame')
    expect(phaseOf('r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 23', 0)).toBe('middlegame')
    expect(phaseOf('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 0)).toBe('opening')
  })
  it('has no clock grade without a clock', () => {
    expect(grade(phaseGrades([move('best')], game(1, 0), 'white', 0), 'Clock').cls).toBeUndefined()
  })
  it('splits later moves into middle game and end game by material', () => {
    const full = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    const bare = '8/5k2/8/8/8/8/4K3/R7 w - - 0 1'
    const g = game(40)
    g.moves.forEach((m, i) => (m.fenBefore = i < 30 ? full : bare))
    const reviewed = Array.from({ length: 40 }, () => move('best'))
    const grades = phaseGrades(reviewed, g, 'white', 0)
    expect(grade(grades, 'Middlegame').note).toBe('100% accuracy over 5 moves')
    expect(grade(grades, 'Endgame').note).toBe('100% accuracy over 5 moves')
    expect(grades.map((x) => x.label)).toEqual(['Openings', 'Middlegame', 'Endgame', 'Tactics', 'Blunders', 'Conversion', 'Clock'])
  })
})
