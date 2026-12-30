import { describe, expect, it } from 'vitest'
import type { Evidenced } from './analyse'
import { phaseGrades, phaseOf, phasesOf } from './phases'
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
  it('counts blunders by how often they come, but never calls one top', () => {
    const some = (n: number, bad: number, cls: MoveClass = 'blunder') => grade(phaseGrades(Array.from({ length: n * 2 }, (_, i) => move(i % 2 === 0 && i / 2 < bad ? cls : 'best')), game(n * 2), 'white', 0), 'Blunders')
    expect(some(20, 3).cls).toBe('mistake')
    expect(some(60, 3).cls).toBe('inaccuracy')
    expect(some(100, 1).cls).toBe('good')
    expect(some(100, 2).cls).toBe('inaccuracy')
    expect(some(40, 1, 'mistake')).toEqual({ label: 'Blunders', cls: 'best', note: '0 blunders and 1 mistake in 40 moves' })
  })
  it('grades each part by the accuracy it shows', () => {
    for (const drop of [0, 1, 3, 6, 12, 25, 50]) {
      const { cls, note } = grade(phaseGrades(Array.from({ length: 20 }, () => ({ ...move('good'), winDrop: drop })), game(20), 'white', 0), 'Openings')
      const shown = Number(/^(\d+)%/.exec(note)![1])
      expect(cls).toBe(shown >= 90 ? 'great' : shown >= 80 ? 'best' : shown >= 68 ? 'good' : shown >= 55 ? 'inaccuracy' : shown >= 40 ? 'mistake' : 'blunder')
    }
    expect(grade(phaseGrades(Array.from({ length: 8 }, () => move('best')), game(8), 'white', 0), 'Openings').cls).toBeUndefined()
  })
  it('judges tactics by the chances that had one good move', () => {
    const chance = (winDrop: number, over = {}): Evidenced => ({ ...move('best'), winDrop, choices: 30, before: { cp: 300, best: '', second: 0 }, ...over })
    const tactics = (list: Evidenced[], g = game(list.length * 2)) => grade(phaseGrades(list.flatMap((m) => [m, move('best')]), g, 'white', 0), 'Tactics')
    expect(tactics([chance(0), chance(30), chance(0), chance(12)])).toEqual({ label: 'Tactics', cls: 'inaccuracy', note: 'Found 2 of 4 chances' })
    expect(tactics([chance(0)])).toEqual({ label: 'Tactics', note: 'Found 1 of 1 chance, too few to judge' })
    // Not chances: the only legal move, another move as good, and a lost position.
    expect(tactics([chance(0, { choices: 1 }), chance(0, { before: { cp: 300, best: '', second: 290 } }), chance(0, { before: { cp: -300, best: '', second: -900 } })]).note).toBe('No tactical chances')
    // Nor is taking back.
    const back = game(8)
    Object.assign(back.moves[3], { san: 'Bxd5', uci: 'e6d5' })
    Object.assign(back.moves[4], { san: 'exd5', uci: 'e4d5' })
    expect(tactics([chance(0), chance(0), chance(0), move('best')], back).note).toBe('Found 2 of 2 chances')
  })
  it('judges conversion by what became of the lead', () => {
    const leading = Array.from({ length: 12 }, () => move('best', 95, 400))
    const after = (result: GameRecord['result'], reviewed = leading) => grade(phaseGrades(reviewed, { ...game(12), result }, 'white', 0), 'Conversion')
    expect(after('1-0')).toMatchObject({ cls: 'great', note: 'Won from ahead, and never let it slip' })
    expect(after('0-1')).toMatchObject({ cls: 'blunder', note: 'Clearly ahead, but lost' })
    expect(after('1/2-1/2').cls).toBe('mistake')
    const slip = leading.map((m, i) => (i === 4 ? { ...m, winDrop: 40 } : m))
    expect(after('1-0', slip)).toMatchObject({ cls: 'best', note: 'Won from ahead, letting the lead slip 1 time' })
    expect(after('1-0', leading.map((m) => ({ ...m, cpWhite: 0 }))).cls).toBeUndefined()
  })
  it('says when you were ahead too briefly to judge', () => {
    const reviewed = Array.from({ length: 12 }, (_, i) => move('best', 95, i === 1 ? 400 : 0))
    expect(grade(phaseGrades(reviewed, game(12), 'white', 0), 'Conversion').note).toBe('Ahead too briefly to judge')
  })
  it('does not take a missing clock for time trouble', () => {
    const g = game(24)
    g.moves.forEach((m, i) => i > 14 && (m.clockMs = 0))
    expect(grade(phaseGrades(Array.from({ length: 24 }, () => move('best')), g, 'white', 0), 'Clock')).toMatchObject({ cls: 'great', note: 'Never short of time or rushed into a bad move' })
  })
  it('judges the clock by time trouble, rushed mistakes and running out', () => {
    const reviewed = Array.from({ length: 40 }, () => move('best'))
    const clock = (change: (g: GameRecord) => void, list = reviewed) => {
      const g = game(list.length)
      change(g)
      return grade(phaseGrades(list, g, 'white', 0), 'Clock')
    }
    const short = (g: GameRecord) => g.moves.forEach((m, i) => i >= 32 && (m.clockMs = 10_000))
    expect(clock(short)).toMatchObject({ cls: 'mistake', note: '4 moves short of time' })
    // Ten seconds go a long way when each move gives three more.
    expect(clock((g) => (short(g), (g.timeControl = { baseMs: 180_000, incrementMs: 3000 }))).cls).toBe('great')
    expect(clock((g) => (g.moves.forEach((m) => (m.elapsedMs = 1000)), (g.moves[6].elapsedMs = 20_000)), reviewed.map((m, i) => (i === 4 || i === 6 ? move('blunder') : m)))).toMatchObject({ cls: 'best', note: '1 bad move rushed with plenty left' })
    // Lost with White to move and four seconds left.
    expect(clock((g) => ((g.result = '0-1'), (g.moves[38].clockMs = 4000)))).toMatchObject({ cls: 'blunder', note: 'Lost with almost no time left' })
  })
  it('stays in the endgame when a pawn becomes a queen', () => {
    const at = (board: string) => ({ fenBefore: `${board} w - - 0 40` })
    expect(phasesOf([at('4k3/8/8/8/8/8/8/QRR1K3'), at('4k3/8/8/8/8/8/8/QR2K3'), at('4k3/8/8/8/8/8/8/QQRRK3')])).toEqual(['endgame', 'endgame', 'endgame'])
    expect(phasesOf([at('q3k3/8/8/8/8/8/8/QRR1K3'), at('4k3/8/8/8/8/8/8/QR2K3'), at('q3k3/8/8/8/8/8/8/QRR1K3')])).toEqual(['middlegame', 'endgame', 'endgame'])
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
    expect(grade(grades, 'Middlegame').note).toBe('100% accuracy over 5 middlegame moves')
    expect(grade(grades, 'Endgame').note).toBe('100% accuracy over 5 endgame moves')
    expect(grades.map((x) => x.label)).toEqual(['Openings', 'Middlegame', 'Endgame', 'Tactics', 'Blunders', 'Conversion', 'Clock'])
  })
})
