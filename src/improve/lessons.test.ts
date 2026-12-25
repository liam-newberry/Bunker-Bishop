import { describe, expect, it } from 'vitest'
import { fromUci } from '../review/fixtures'
import type { Evaluation } from '../review/engine'
import type { GameRecord, MoveClass, ReviewedMove } from '../types'
import { known, byPhase, clockTrouble, mine, outdated, study, themeOf, weaknesses, type Studied } from './lessons'

const move = (cls: MoveClass, winDrop = 0): ReviewedMove => ({ cls, winDrop, accuracy: 90, cpWhite: 0, bestUci: 'e4d5' })
// 1. e4 d5 2. Qg4 Bxg4: White gives the queen away.
const game = (over: Partial<GameRecord> = {}): GameRecord => ({ ...fromUci(['e2e4', 'd7d5', 'd1g4', 'c8g4']), white: 'You', black: 'Bot (1500)', ...over })
const reviewed = [move('book'), move('good', 2), move('blunder', 60), move('best')]
const look = async (fen: string): Promise<Evaluation> =>
  fen.includes(' b ') ? { cp: 800, best: 'c8g4', pv: ['c8g4'] } : { cp: 30, best: 'e4d5', second: -80, pv: ['e4d5', 'd8d5'] }

describe('one game', () => {
  it('finds your moves whichever side you had', () => {
    expect(mine(game())).toEqual([0, 2])
    expect(mine(game({ white: 'Bot (1500)', black: 'You' }))).toEqual([1, 3])
    expect(mine(game({ white: 'Someone' }))).toEqual([])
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
  it('checks an old lesson about a last move again', async () => {
    const short = game({ moves: game().moves.slice(0, 3) })
    const { whole, ...old } = await study(short, reviewed.slice(0, 3), look)
    expect(whole).toBe(true)
    expect(outdated(old, () => short)).toBe(true)
    expect(outdated(old, game)).toBe(false) // that lesson was not the last move
    expect(outdated({ ...old, whole }, () => short)).toBe(false)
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
})
