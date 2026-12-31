import { describe, expect, it } from 'vitest'
import type { Evidenced } from './analyse'
import { markEnding } from '../pgn/ending'
import { phaseGrades, phasesOf } from './phases'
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
    expect(some(100, 4).cls).toBe('mistake')
    expect(some(40, 1, 'mistake')).toEqual({ label: 'Blunders', cls: 'best', note: '0 blunders and 1 mistake in 40 moves' })
  })
  it('grades each part by the accuracy it shows, when no ground was lost', () => {
    for (const drop of [0, 1, 3, 6, 12, 25, 50]) {
      const { cls, note } = grade(phaseGrades(Array.from({ length: 20 }, () => ({ ...move('good'), winDrop: drop })).map((m, i) => (i === 18 ? { ...m, winDrop: 0 } : m)), game(20), 'white', 0), 'Openings')
      const shown = Number(/^(\d+)%/.exec(note)![1])
      expect(cls).toBe(shown >= 94 ? 'great' : shown >= 88 ? 'best' : shown >= 74 ? 'good' : shown >= 50 ? 'inaccuracy' : shown >= 15 ? 'mistake' : 'blunder')
    }
    expect(grade(phaseGrades(Array.from({ length: 8 }, () => move('best')), game(8), 'white', 0), 'Openings').cls).toBeUndefined()
  })
  it('judges tactics by the chances that had one good move', () => {
    const chance = (winDrop: number, over = {}): Evidenced => ({ ...move('best'), winDrop, choices: 30, before: { cp: 300, best: '', second: 0 }, ...over })
    const tactics = (list: Evidenced[], g = game(list.length * 2)) => grade(phaseGrades(list.flatMap((m) => [m, move('best')]), g, 'white', 0), 'Tactics')
    expect(tactics([chance(0), chance(30), chance(0), chance(12)])).toEqual({ label: 'Tactics', cls: 'good', note: 'Found 2 of 4 chances' })
    // One chance says less than several.
    expect(tactics([chance(0)])).toEqual({ label: 'Tactics', cls: 'best', note: 'Found 1 of 1 chance' })
    expect(tactics([chance(30)]).cls).toBe('mistake')
    expect([tactics([chance(0), chance(0), chance(0)]).cls, tactics([chance(30), chance(30), chance(30), chance(30)]).cls]).toEqual(['great', 'blunder'])
    // Not chances: the only legal move, another move as good, and a lost position.
    expect(tactics([chance(0, { choices: 1 }), chance(0, { before: { cp: 300, best: '', second: 290 } }), chance(0, { before: { cp: -300, best: '', second: -900 } })]).note).toBe('No tactical chances')
    // Nor is taking back.
    const back = game(8)
    Object.assign(back.moves[3], { san: 'Bxd5', uci: 'e6d5' })
    Object.assign(back.moves[4], { san: 'exd5', uci: 'e4d5' })
    expect(tactics([chance(0), chance(0), chance(0), move('best')], back).note).toBe('Found 2 of 2 chances')
  })
  it('takes neither taking back nor leaving check for a chance, only for what missing it lost', () => {
    const after = (san: string, winDrop = 12) => {
      const chance: Evidenced = { ...move('mistake'), winDrop, choices: 30, before: { cp: 300, best: 'e4d5', second: 0 } }
      const g = game(6)
      for (const i of [1, 3]) Object.assign(g.moves[i], { san, uci: 'e6d5' })
      const list = [move('best'), move('best'), chance, move('best'), chance, move('best')]
      return grade(phaseGrades(list, g, 'white', 0), 'Tactics').note
    }
    expect(after('Nd5')).toBe('Found 0 of 2 chances')
    expect(after('Nxd5')).toBe('No tactical chances')
    expect(after('Nd5+')).toBe('No tactical chances')
    expect(after('Nxd5', 40)).toBe('Gave away 2 chances')
  })
  it('does not judge a short part, however bad a move in it', () => {
    const list = [{ ...move('blunder'), winDrop: 45 }, move('best')]
    expect(grade(phaseGrades(list, game(2), 'white', 0), 'Openings')).toEqual({ label: 'Openings', note: 'Too few opening moves' })
  })
  it('counts the ground you lost in a part, but not a bad start or a gift', () => {
    const part = (...wins: number[]) => grade(phaseGrades(wins.flatMap((cp): Evidenced[] => [{ ...move('best'), before: { cp, best: '' } }, move('best')]), game(wins.length * 2), 'white', 0), 'Openings')
    expect(part(0, 0, 0, 0, 0, 0).cls).toBe('great')
    expect(part(-600, -600, -600, -600, -600, -600).cls).toBe('great')
    expect(part(-600, -600, -600, 600, 600, 600).cls).toBe('great')
    expect(part(600, 600, 600, 0, 0, 0)).toEqual({ label: 'Openings', cls: 'good', note: '100% accuracy over 6 opening moves, losing ground' })
  })
  it('holds a part back for its blunders, whatever its accuracy', () => {
    const part = (blunders: number) => grade(phaseGrades(Array.from({ length: 60 }, (_, i) => (i % 2 === 0 && i < blunders * 2 ? { ...move('blunder'), winDrop: 16 } : move('best'))), game(60), 'white', 0), 'Openings')
    expect(part(0).cls).toBe('great')
    expect(part(1)).toMatchObject({ cls: 'good', note: expect.stringMatching(/, with 1 blunder$/) })
    expect(['inaccuracy', 'mistake', 'blunder']).toContain(part(2).cls)
  })
  it('counts a miss among the blunders only if it cost something', () => {
    const some = (winDrop: number) => grade(phaseGrades(Array.from({ length: 40 }, (_, i) => (i === 0 ? { ...move('miss'), winDrop } : move('best'))), game(40), 'white', 0), 'Blunders')
    expect(some(40)).toMatchObject({ cls: 'best', note: '0 blunders, 0 mistakes and 1 costly miss in 20 moves' })
    expect(some(3)).toMatchObject({ cls: 'great', note: '0 blunders and 0 mistakes in 20 moves' })
  })
  it('judges conversion by what became of the lead', () => {
    const leading = Array.from({ length: 12 }, () => move('best', 95, 400))
    const after = (result: GameRecord['result'], reviewed = leading) => grade(phaseGrades(reviewed, { ...game(12), result }, 'white', 0), 'Conversion')
    expect(after('1-0')).toMatchObject({ cls: 'great', note: 'Won from ahead, and never let it slip' })
    const thrown = Array.from({ length: 12 }, (_, i) => move('best', 95, i > 9 ? -300 : 500))
    expect(after('0-1', thrown)).toMatchObject({ cls: 'blunder', note: 'Winning, but lost' })
    expect(after('1/2-1/2', thrown).cls).toBe('mistake')
    const slip = leading.map((m, i) => (i === 4 ? { ...m, winDrop: 40 } : m))
    expect(after('1-0', slip)).toMatchObject({ cls: 'best', note: 'Won from ahead, letting the lead slip 1 time' })
    expect(after('1-0', leading.map((m) => ({ ...m, cpWhite: 0 }))).cls).toBeUndefined()
    const often = leading.map((m, i) => (i % 2 ? m : { ...m, winDrop: 40 }))
    expect(after('1-0', often)).toMatchObject({ cls: 'mistake', note: 'Won from ahead, letting the lead slip 5 times' })
  })
  it('leaves a loss on time while still ahead to the clock', () => {
    const leading = Array.from({ length: 12 }, () => move('best', 95, 500))
    const g = { ...game(12), result: '0-1' as const }
    markEnding(g, true)
    const both = phaseGrades(leading, g, 'white', 0)
    expect(grade(both, 'Conversion')).toMatchObject({ cls: 'best', note: 'Still ahead when the game ended, and never let it slip' })
    expect(grade(both, 'Clock').cls).toBe('blunder')
    markEnding(g, false) // resigned while ahead
    expect(grade(phaseGrades(leading, g, 'white', 0), 'Conversion').cls).toBe('blunder')
    markEnding(g, true)
    const gone = leading.map((m, i) => (i > 7 ? { ...m, cpWhite: -300 } : m))
    expect(grade(phaseGrades(gone, g, 'white', 0), 'Conversion').cls).toBe('blunder')
  })
  it('sees a lead slip away a little at a time', () => {
    const scores = [400, 400, 400, 250, 100, 0, 200, 400, 400, 400]
    const reviewed = scores.flatMap((cp) => [move('good', 95, cp), move('good', 95, cp)])
    expect(grade(phaseGrades(reviewed, { ...game(20), result: '1-0' }, 'white', 0), 'Conversion')).toMatchObject({ cls: 'best', note: 'Won from ahead, letting the lead slip 1 time' })
  })
  it('is milder about a smaller lead', () => {
    const small = Array.from({ length: 12 }, () => move('best', 95, 260))
    const after = (result: GameRecord['result']) => grade(phaseGrades(small.map((m, i) => (i > 9 ? { ...m, cpWhite: 0 } : m)), { ...game(12), result }, 'white', 0), 'Conversion').cls
    expect([after('0-1'), after('1/2-1/2')]).toEqual(['mistake', 'inaccuracy'])
  })
  it('does not take a resignation for a loss on time', () => {
    const g = { ...game(40), result: '0-1' as const }
    g.moves[38].clockMs = 4000
    const clock = () => grade(phaseGrades(Array.from({ length: 40 }, () => move('best')), g, 'white', 0), 'Clock').cls
    expect(clock()).toBe('mistake') // an old game that doesn't say
    markEnding(g, false)
    expect(clock()).toBe('best') // one move short of time
  })
  it('says when you were ahead too briefly to judge', () => {
    const reviewed = Array.from({ length: 12 }, (_, i) => move('best', 95, i > 8 ? 400 : 0))
    expect(grade(phaseGrades(reviewed, game(12), 'white', 0), 'Conversion').note).toBe('Ahead too briefly to judge')
    // Thrown away at once is no lack of evidence.
    const thrown = Array.from({ length: 12 }, (_, i): Evidenced => ({ ...move(i === 2 ? 'blunder' : 'best', 95, i === 1 ? 600 : -400), winDrop: i === 2 ? 71 : 0 }))
    expect(grade(phaseGrades(thrown, { ...game(12), result: '0-1' }, 'white', 0), 'Conversion')).toMatchObject({ cls: 'blunder', note: 'Winning, but lost' })
    expect(grade(phaseGrades(thrown, game(12), 'white', 0), 'Conversion')).toMatchObject({ cls: 'good', note: 'Won from ahead, letting the lead slip 1 time and falling behind' })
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
    expect(clock(short)).toMatchObject({ cls: 'inaccuracy', note: '4 moves short of time' })
    // Ten seconds go a long way when each move gives five more.
    expect(clock((g) => (short(g), (g.timeControl = { baseMs: 180_000, incrementMs: 5000 }))).cls).toBe('great')
    expect(clock((g) => (g.moves.forEach((m) => (m.elapsedMs = 1000)), (g.moves[6].elapsedMs = 20_000)), reviewed.map((m, i) => (i === 4 || i === 6 ? { ...move('blunder'), winDrop: 30 } : m)))).toMatchObject({ cls: 'best', note: '1 bad move rushed with plenty left' })
    // Lost with White to move and four seconds left.
    expect(clock((g) => ((g.result = '0-1'), (g.moves[38].clockMs = 4000)))).toMatchObject({ cls: 'mistake', note: 'Lost with almost no time left' })
    // Three bad moves at once, and most of the clock never used.
    const rushing = (g: GameRecord) => g.moves.forEach((m, i) => (m.elapsedMs = [4, 6, 8].includes(i) ? 500 : 20_000))
    const three = reviewed.map((m, i) => ([4, 6, 8].includes(i) ? { ...move('blunder'), winDrop: 30 } : m))
    expect(clock(rushing, three)).toMatchObject({ cls: 'good', note: '3 bad moves rushed with plenty left' })
    expect(clock((g) => (rushing(g), (g.result = '0-1')), three)).toMatchObject({ cls: 'inaccuracy', note: '3 bad moves rushed with plenty left, lost with 67% of the time unused' })
  })
  it('splits a game where Lichess does', () => {
    const at = (board: string) => ({ fenBefore: `${board} w - - 0 20` })
    const start = at('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR')
    const developed = at('3r1rk1/pppbqppp/2np1n2/2b1p3/2B1P3/2NPBN2/PPP1QPPP/3R1RK1')
    const bare = at('4k3/8/8/8/8/8/8/QR2K3')
    expect(phasesOf([start, developed, start, bare])).toEqual(['opening', 'middlegame', 'middlegame', 'endgame'])
    expect(phasesOf([at('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R')])).toEqual(['opening']) // still with pieces at home
    // Ten pieces left is a middle game wherever they stand, and six an endgame.
    expect(phasesOf([at('rnbqk3/pppppppp/8/8/8/8/PPPPPPPP/RNBQKB2')])).toEqual(['middlegame'])
    expect(phasesOf([at('rn1qk3/8/8/8/8/8/8/RN1QK3')])).toEqual(['endgame'])
    expect(phasesOf([bare, at('rnbqk3/8/8/8/8/8/8/QQRRK3')])).toEqual(['endgame', 'endgame']) // a new queen changes nothing
  })
  it('knows a loss on time when the game says so', () => {
    const g = { ...game(20), result: '0-1' as const }
    const reviewed = Array.from({ length: 20 }, () => move('best'))
    expect(grade(phaseGrades(reviewed, g, 'white', 0), 'Clock').cls).toBe('great')
    markEnding(g, true)
    expect(grade(phaseGrades(reviewed.slice(0, 4), g, 'white', 0), 'Clock').cls).toBe('blunder') // however short
    expect(grade(phaseGrades(reviewed, g, 'white', 0), 'Clock')).toMatchObject({ cls: 'blunder', note: 'Lost on time' })
    expect(grade(phaseGrades(reviewed, g, 'black', 1), 'Clock').cls).toBe('great')
  })
  it('counts the chances you give away, whatever the reply', () => {
    const bad = (winDrop: number, second = 0): Evidenced => ({ ...move('blunder'), winDrop, choices: 30, before: { cp: 0, best: '', second: 0 }, after: { cp: 400, best: '', second } })
    const chance: Evidenced = { ...move('best'), choices: 30, before: { cp: 400, best: '', second: 0 } }
    const tactics = (list: Evidenced[]) => grade(phaseGrades(list, game(list.length), 'white', 0), 'Tactics')
    // Also when the game ends there, or when many replies are as good.
    for (const list of [[bad(40)], [bad(40), chance], [bad(80, 390), move('best')]]) expect(tactics(list)).toEqual({ label: 'Tactics', cls: 'mistake', note: 'Gave away 1 chance' })
    expect(tactics([bad(14)]).note).toBe('No tactical chances')
    expect(tactics([chance, move('best'), bad(40)]).note).toBe('Found 1 of 1 chance, gave away 1')
    // Not twice for one move that was a missed chance too.
    expect(tactics([{ ...chance, winDrop: 40 }]).note).toBe('Found 0 of 1 chance')
  })
  it('counts a short checkmate as a chance, missed if the mate is gone', () => {
    const mating = (after: Partial<NonNullable<Evidenced['after']>>): Evidenced => ({ ...move('best'), choices: 30, before: { cp: 10_000, mate: 2, best: '', second: 9000 }, after: { cp: -900, best: '', ...after } })
    const [kept, gone] = [mating({ cp: -10_000, mate: -1 }), mating({})]
    const note = (...moves: Evidenced[]) => grade(phaseGrades(moves.flatMap((m) => [m, move('best')]), game(moves.length * 2), 'white', 0), 'Tactics').note
    expect(note(kept, move('best'), gone)).toBe('Found 1 of 2 chances')
    // The moves of one checkmate are one chance, lost if the last lets it go.
    expect([note(kept, kept, kept), note(kept, kept, gone)]).toEqual(['Found 1 of 1 chance', 'Found 0 of 1 chance'])
  })
  it('follows a checkmate through taking back', () => {
    const mating = (mate: number): Evidenced => ({ ...move('best'), choices: 30, before: { cp: 10_000, mate, best: 'g5g6', second: 0 }, after: { cp: -10_000, mate: 1 - mate || -1, best: '' } })
    const g = game(6)
    Object.assign(g.moves[1], { san: 'fxg6', uci: 'f7g6' })
    const list: Evidenced[] = [mating(3), move('best'), mating(2), move('best'), mating(1), move('best')]
    expect(grade(phaseGrades(list, g, 'white', 0), 'Tactics').note).toBe('Found 1 of 1 chance')
    list[2] = { ...list[2], winDrop: 8, after: { cp: -900, best: '' } }
    expect(grade(phaseGrades(list, g, 'white', 0), 'Tactics').note).toBe('Found 1 of 2 chances')
    // Letting it go is one failure, not also a chance given away.
    list[2] = { ...list[2], winDrop: 50, after: { cp: 0, best: '' } }
    expect(grade(phaseGrades(list.slice(0, 4), g, 'white', 0), 'Tactics').note).toBe('Found 0 of 1 chance')
  })
  it('says nothing of an endgame lost before it began', () => {
    const bare = '4k3/8/8/8/8/8/8/QR2K3 w - - 0 40'
    const part = (cp: number) => {
      const g = game(12)
      g.moves.forEach((m) => (m.fenBefore = bare))
      return grade(phaseGrades(Array.from({ length: 12 }, (): Evidenced => ({ ...move('best'), before: { cp, best: '' } })), g, 'white', 0), 'Endgame')
    }
    expect(part(-900)).toEqual({ label: 'Endgame', note: 'Already lost by then' })
    expect(part(-300).cls).toBe('great')
  })
  it('has no clock grade without a clock', () => {
    expect(grade(phaseGrades([move('best')], game(1, 0), 'white', 0), 'Clock').cls).toBeUndefined()
  })
  it('splits later moves into middle game and end game by material', () => {
    const full = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    const half = 'rnbqk3/pppppppp/8/8/8/8/PPPPPPPP/RNBQKB2 w - - 0 11'
    const bare = '8/5k2/8/8/8/8/4K3/R7 w - - 0 1'
    const g = game(40)
    g.moves.forEach((m, i) => (m.fenBefore = i < 20 ? full : i < 30 ? half : bare))
    const reviewed = Array.from({ length: 40 }, () => move('best'))
    const grades = phaseGrades(reviewed, g, 'white', 0)
    expect(grade(grades, 'Middlegame').note).toBe('100% accuracy over 5 middlegame moves')
    expect(grade(grades, 'Endgame').note).toBe('100% accuracy over 5 endgame moves')
    expect(grades.map((x) => x.label)).toEqual(['Openings', 'Middlegame', 'Endgame', 'Tactics', 'Blunders', 'Conversion', 'Clock'])
  })
})
