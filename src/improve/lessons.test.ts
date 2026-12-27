import { describe, expect, it } from 'vitest'
import { fromUci } from '../review/fixtures'
import type { Evaluation } from '../review/engine'
import type { GameRecord, MoveClass, ReviewedMove } from '../types'
import { myPlies } from '../saved'
import { known, byPhase, changes, clockTrouble, study, themeOf, weaknesses, type Studied } from './lessons'

const move = (cls: MoveClass, winDrop = 0): ReviewedMove => ({ cls, winDrop, accuracy: 90, cpWhite: 0, bestUci: 'e4d5' })
// 1. e4 d5 2. Qg4 Bxg4: White gives the queen away.
const game = (over: Partial<GameRecord> = {}): GameRecord => ({ ...fromUci(['e2e4', 'd7d5', 'd1g4', 'c8g4']), white: 'You', black: 'Bot (1500)', ...over })
const reviewed = [move('book'), move('good', 2), move('blunder', 60), move('best')]
const look = async (fen: string): Promise<Evaluation> =>
  fen.includes(' b ') ? { cp: 800, best: 'c8g4', pv: ['c8g4'] } : { cp: 30, best: 'e4d5', second: -80, pv: ['e4d5', 'd8d5'] }

describe('one game', () => {
  it('finds your moves whichever side you had', () => {
    expect(myPlies(game())).toEqual([0, 2])
    expect(myPlies(game({ white: 'Bot (1500)', black: 'You' }))).toEqual([1, 3])
    expect(myPlies(game({ white: 'Someone' }))).toEqual([])
  })
  it('says what went wrong, and that the answer stood out', async () => {
    const found = await study(game(), reviewed, look)
    expect(found.lessons).toEqual([expect.objectContaining({ ply: 2, uci: 'd1g4', best: 'e4d5', theme: 'loose', phase: 'opening', lost: 60, clear: true, low: false })])
    expect(found.moves.opening).toEqual([2, 60])
    expect(found.against).toBe('Bot (1500)')
    expect(found.calm).toEqual([0, 0]) // no clock, so nothing to say about it
  })
  it('does not call it a puzzle when several moves are as good', async () => {
    const found = await study(game(), reviewed, async (fen) => ({ ...(await look(fen)), second: 20 }))
    expect(found.lessons[0].clear).toBe(false)
  })
  it('copes with a mistake on the last move', async () => {
    const short = game({ moves: game().moves.slice(0, 3) })
    expect((await study(short, reviewed.slice(0, 3), look)).lessons).toHaveLength(1)
  })
  it('sees the mate a last move lets in, whether or not it was played', async () => {
    const mate = async (fen: string): Promise<Evaluation> =>
      fen.startsWith('rnb1kbnr') ? { cp: -10_000, best: '' } : fen.includes(' b ') ? { cp: 10_000, mate: 1, best: 'd8h4', pv: ['d8h4'] } : { cp: -80, best: 'e2e3', pv: ['e2e3'] }
    const fools = { ...fromUci(['f2f3', 'e7e5', 'g2g4', 'd8h4']), white: 'You', black: 'Bot (1500)' }
    const grades = [move('good'), move('best'), move('blunder', 45), move('best')]
    const played = await study(fools, grades, mate)
    const resigned = await study({ ...fools, moves: fools.moves.slice(0, 3) }, grades.slice(0, 3), mate)
    expect(played.lessons[0].theme).toBe('mate')
    expect(resigned.lessons).toEqual(played.lessons)
  })
  it('goes by what the review saw, not by a second look', async () => {
    const graded = reviewed.map((m) => ({ ...m, before: { cp: 40, best: 'b1c3', second: 30 }, after: { cp: 700, best: 'c8g4', pv: ['c8g4'] } }))
    const [found] = (await study(game(), graded, async () => { throw new Error('asked again') })).lessons
    expect(found).toMatchObject({ best: 'b1c3', clear: false })
  })
  it('notices time trouble', async () => {
    const timed = game({ timeControl: { baseMs: 100_000, incrementMs: 0 } })
    timed.moves = timed.moves.map((m, i) => ({ ...m, clockMs: i === 2 ? 5_000 : 60_000 }))
    const found = await study(timed, reviewed, look)
    expect([found.low, found.calm]).toEqual([[1, 1], [1, 0]])
  })
})

it('groups causes', () => {
  expect(themeOf({ how: 'allowed', kind: 'fork' })).toBe('fork')
  expect(themeOf({ how: 'allowed', kind: 'skewer' })).toBe('line')
  expect(themeOf({ how: 'allowed', kind: 'later' })).toBe('loose')
  expect(themeOf({ how: 'missed', kind: 'mate' })).toBe('missedMate')
  expect(themeOf({ how: 'missed', kind: 'fork' })).toBe('chance')
  expect(themeOf({ how: 'quiet' })).toBe('quiet')
})

describe('many games', () => {
  const lesson = (theme: 'fork' | 'loose', lost: number) => ({ theme, lost }) as Studied['lessons'][number]
  it('are not taken from the other side of the same game', () => {
    const book = { a: one({ against: 'Ann (1500)' }), b: one({ against: 'Bob (1400)' }) }
    expect(Object.keys(known([{ key: 'a', against: 'Ann (1500)' }, { key: 'b', against: 'Ann (1500)' }, { key: 'c', against: '' }], book))).toEqual(['a'])
  })
  const one = (over: Partial<Studied>): Studied => ({ at: '', against: '', lessons: [], moves: { opening: [0, 0], middlegame: [0, 0], endgame: [0, 0] }, low: [0, 0], calm: [0, 0], ...over })
  it('ranks by what it cost, not how often', () => {
    expect(weaknesses([one({ lessons: [lesson('loose', 12), lesson('loose', 12)] }), one({ lessons: [lesson('fork', 70)] })])).toEqual([
      { theme: 'fork', count: 1, lost: 70 }, { theme: 'loose', count: 2, lost: 24 },
    ])
  })
  it('judges a part of the game only with enough moves', () => {
    const phases = byPhase([one({ moves: { opening: [50, 100], middlegame: [39, 400], endgame: [0, 0] } })])
    expect(phases.map((p) => p.perMove)).toEqual([2, undefined, undefined])
  })
  it('speaks of the clock only with enough to go on', () => {
    expect(clockTrouble([one({ low: [5, 3], calm: [100, 5] })])).toBeUndefined()
    expect(clockTrouble([one({ low: [20, 8], calm: [100, 5] })])).toEqual({ low: 0.4, calm: 0.05, moves: 20 })
  })
  describe('compared with the ones before', () => {
    const span = (count: number, theme: 'fork' | 'loose' = 'fork', over: Partial<Studied> = {}) => // 20 games of 40 moves, with this many mistakes
      Array.from({ length: 20 }, (_, i) => one({ moves: { opening: [10, 0], middlegame: [20, 0], endgame: [10, 0] }, lessons: Array.from({ length: Math.floor(count / 20) + (i < count % 20 ? 1 : 0) }, () => lesson(theme, 20)), ...over }))
    it('says nothing until there are 20 on each side, all graded the same way', () => {
      expect(changes([])).toBeUndefined()
      expect(changes([...span(20), ...span(60).slice(1)])).toBeUndefined()
      expect(changes([...span(20), ...span(60, 'fork', { old: true })])).toBeUndefined()
      expect(changes([...span(20), ...span(60)])).toBeDefined()
    })
    it('tells a change from luck, both ways', () => {
      expect(changes([...span(20), ...span(60)])!.all).toEqual({ now: 2.5, before: 7.5, trend: 'fewer' })
      expect(changes([...span(60), ...span(20)])!.all.trend).toBe('more')
      expect(changes([...span(40), ...span(48)])!.all.trend).toBe('unclear')
      expect(changes([...span(0), ...span(0)])).toMatchObject({ all: { now: 0, before: 0, trend: 'unclear' }, themes: [] })
      expect(changes([...span(0), ...span(3)])!.all.trend).toBe('unclear') // too few to mean much
    })
    it('is not fooled by a few messy games', () => {
      const messy = span(0).map((g, i) => (i < 2 ? { ...g, lessons: Array.from({ length: 12 }, () => lesson('fork', 20)) } : g))
      expect(changes([...span(8), ...messy])!.all).toMatchObject({ now: 1, before: 3, trend: 'unclear' })
    })
    it('goes by moves, not games, and by the newest 100', () => {
      const short = span(40).map((g) => ({ ...g, moves: { opening: [20, 0], middlegame: [0, 0], endgame: [0, 0] } }) as Studied)
      expect(changes([...short, ...span(20)])!.all.trend).toBe('more') // twice the mistakes in half the moves
      const fifty = (count: number) => [...span(count), ...span(count), ...span(count).slice(10)]
      expect(changes([...fifty(40), ...fifty(40), ...span(400)])).toMatchObject({ span: 50, all: { trend: 'unclear' } })
      expect(changes([...span(20), ...span(60), ...span(60).slice(19)])!.span).toBe(20)
    })
    it('says nothing from a few moves, and is not sure of luck because there were no mistakes', () => {
      const games = (moves: number, count: number) => span(count).map((g) => ({ ...g, moves: { opening: [moves, 0], middlegame: [0, 0], endgame: [0, 0] } }) as Studied)
      expect(changes([...games(1, 0), ...games(40, 40)])).toBeUndefined()
      expect(changes([...games(15, 0), ...games(15, 5)])!.all.trend).toBe('unclear')
      expect(changes([...games(40, 0), ...games(40, 40)])!.all.trend).toBe('fewer')
    })
    it('looks at each kind of mistake by itself', () => {
      expect(changes([...span(10, 'fork'), ...span(50, 'loose')])!.themes).toEqual([
        { theme: 'loose', now: 0, before: 6.25, trend: 'fewer' }, { theme: 'fork', now: 1.25, before: 0, trend: 'more' },
      ])
    })
    it('notices stronger opponents, if most have a rating', () => {
      const against = (name: string) => span(20, 'fork', { against: name })
      expect(changes([...against('Bot Rosie (1500)'), ...against('Bot (1200)')])!.harder).toBe(300)
      expect(changes([...against('Ann'), ...against('Bot (1200)')])!.harder).toBe(0)
    })
  })
})
