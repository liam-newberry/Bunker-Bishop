import { describe, expect, it } from 'vitest'
import { fromPgn } from '../pgn/pgn'
import { awards, worstDeficit, type Finished } from './awards'
import { fresh } from './view'

const play = (moves: string, { white = 'You', black = 'Bot (1500)', result = '1-0', date = '2026.01.01', headers = '', ...rest }: Record<string, string> & Partial<Pick<Finished, 'summary'>> = {}): Finished => ({
  game: fromPgn(`[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n[Date "${date}"]\n${headers}\n\n${moves} ${result}`),
  brilliant: false,
  ...(rest as object),
})
const SCHOLAR = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#'
const FOOL = '1. f3 e5 2. g4 Qh4#'
const get = (games: Finished[], name: string) => awards(games).find((a) => a.name === name)!
const has = (games: Finished[], name: string) => get(games, name).have >= get(games, name).goal

describe('awards', () => {
  it('start empty, and every one can be shown', () => {
    expect(awards([]).every((a) => a.have === 0 && a.goal > 0 && a.icon)).toBe(true)
    expect(new Set(awards([]).map((a) => a.name)).size).toBe(awards([]).length)
  })

  it('count wins from your side only', () => {
    expect(has([play(SCHOLAR)], 'First win')).toBe(true)
    expect(has([play(FOOL, { result: '0-1' })], 'First win')).toBe(false)
    expect(has([play(FOOL, { white: 'Bot (2450)', black: 'You', result: '0-1' })], 'Giant killer')).toBe(true)
    expect(has([play(SCHOLAR, { white: 'A', black: 'B' })], 'First win')).toBe(false)
  })

  it('leave out games that began from a position', () => {
    const custom = play('1. Ra8#', { headers: '[FEN "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"]' })
    expect(has([custom], 'First win')).toBe(false)
  })

  it('want a recorded clock time for a win under pressure', () => {
    const win = (time: string) => play(`1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# ${time}`, { headers: '[TimeControl "60+0"]' })
    expect(has([win('{ [%clk 0:00:09] }')], 'Under pressure')).toBe(true)
    expect(has([win('{ [%clk 0:00:10] }')], 'Under pressure')).toBe(false)
    expect(has([win('')], 'Under pressure')).toBe(false)
  })

  it('want wins in a row, and remember which game did it', () => {
    const win = (date: string) => play(SCHOLAR, { date })
    const loss = play(FOOL, { result: '0-1' })
    expect(has([win('1'), win('2'), loss, win('3')], 'On a roll')).toBe(false)
    expect(get([loss, win('a'), win('b'), win('c'), win('d')], 'On a roll')).toMatchObject({ have: 3, date: 'c' })
  })

  it('tell a mate from a win, and see how it was given', () => {
    expect(has([play(SCHOLAR)], 'Quick finish')).toBe(true)
    expect(has([play('1. e4 e5')], 'Quick finish')).toBe(false)
    expect(has([play(SCHOLAR)], 'Humble mate')).toBe(false)
    expect(has([play(SCHOLAR)], 'Who needs her?')).toBe(false)
  })

  it('measure how far behind you were, ignoring the middle of a trade', () => {
    const trade = play('1. e4 d5 2. exd5 Qxd5 3. Nc3 Qxg2 4. Bxg2').game
    expect(worstDeficit(trade)).toBeLessThanOrEqual(1)
    const lost = play('1. e4 e5 2. Qh5 Nf6 3. a3 Nxh5 4. a4 a6 5. b3').game
    expect(worstDeficit(lost)).toBe(9)
  })

  it('count different openings, not variations', () => {
    const at = (opening: string) => ({ ...play(SCHOLAR), summary: { opening } })
    expect(get([at('Sicilian Defense: Najdorf'), at('Sicilian Defense'), at('Italian Game')], 'Explorer').have).toBe(2)
  })

  it('are announced once, and not on the first look', () => {
    const one = awards([play(SCHOLAR)])
    expect(fresh(awards([]))).toEqual([]) // first look
    expect(fresh(one).map((a) => a.name)).toContain('First win')
    expect(fresh(one)).toEqual([])
  })
})
