import { describe, expect, it } from 'vitest'
import { fromPgn } from '../pgn/pgn'
import { clocksBefore, moveTimes, shortOfTime, spoken, typical } from './times'

const game = (moves: string, clock = '60+1') => fromPgn(`[TimeControl "${clock}"]\n[Result "*"]\n\n${moves} *`)

describe('move times', () => {
  it('knows when time is short, less so when each move gives some back', () => {
    const short = (left: number, base: number, add = 0) => shortOfTime(left * 1000, { baseMs: base * 1000, incrementMs: add * 1000 })
    expect([short(5, 60), short(7, 60), short(29, 1800), short(31, 1800)]).toEqual([true, false, true, false])
    expect([short(13, 180, 2), short(15, 180, 2)]).toEqual([true, false])
    // Some games start at zero and only add time, so little is left all along. A move without a clock says nothing.
    expect([short(1, 0, 1), short(0, 60), short(5, 0)]).toEqual([false, false, false])
  })
  it('are read from our own games', () => {
    expect(moveTimes(game('1. e4 { [%clk 0:00:58] [%emt 0:00:03] } e5 { [%clk 0:01:01] [%emt 0:00:00] }'))).toEqual([3000, 0])
  })

  it('are worked out from the clocks when only those are kept', () => {
    const clocks = '1. e4 { [%clk 0:01:00] } e5 { [%clk 0:00:59] } 2. Nf3 { [%clk 0:00:51] } Nc6 { [%clk 0:01:00] }'
    expect(moveTimes(game(clocks))).toEqual([0, 1000, 10000, 0])
  })

  it('are filled in from the clocks when only some moves say', () => {
    const mixed = '1. e4 { [%clk 0:02:59] [%emt 0:00:03] } e5 { [%clk 0:02:57] } 2. Nf3 { [%clk 0:02:56] }'
    expect(moveTimes(game(mixed, '180+2'))).toEqual([3000, 3000, 5000])
  })

  it('do not change because another move says more', () => {
    const clocks = (third: string) => `1. e4 { [%clk 0:03:00] } e5 { [%clk 0:03:00] } 2. Nf3 { [%clk 0:02:58]${third} }`
    expect(moveTimes(game(clocks(''), '180+2'))).toEqual([0, 0, 4000])
    expect(moveTimes(game(clocks(' [%emt 0:00:04]'), '180+2'))).toEqual([0, 0, 4000])
  })

  it('have gaps where nothing is known', () => {
    const third = (more: string) => moveTimes(game(`1. e4 { [%clk 0:03:00] } e5 2. Nf3 { [%clk 0:02:58]${more} } Nc6 { [%clk 0:02:50] }`, '180+2'))
    expect(third('')).toEqual([0, undefined, 4000, undefined])
    expect(third(' [%emt 0:00:04]')).toEqual([0, undefined, 4000, undefined])
    expect(typical([1, undefined, 3], 1)).toBeUndefined()
  })

  it('are not guessed from a file that times only a move here and there', () => {
    expect(moveTimes(game('1. e4 { [%emt 0:00:15] } e5 2. Nf3 Nc6 3. Bb5 a6'))).toEqual([15000, ...Array(5).fill(undefined)])
    // Timed throughout, a zero is a quick move.
    expect(moveTimes(game('1. e4 { [%emt 0:00:02] } e5 2. Nf3 { [%emt 0:00:00] } Nc6 3. Bb5 { [%emt 0:00:04] }'))).toEqual([2000, undefined, 0, undefined, 4000])
  })

  it('give the clock before each move, with or without the clock written down', () => {
    expect(clocksBefore(game('1. e4 { [%emt 0:00:20] } e5 { [%emt 0:00:05] } 2. Nf3 { [%emt 0:00:30] } Nc6 3. Bb5 a6'))).toEqual([60_000, 60_000, 41_000, 56_000, 12_000, 56_000])
    expect(clocksBefore(game('1. e4 { [%clk 0:00:50] } e5 { [%clk 0:00:58] } 2. Nf3 Nc6'))).toEqual([60_000, 60_000, 50_000, 58_000])
    expect(clocksBefore(game('1. e4 e5 2. Nf3'))).toEqual([60_000, 60_000, 60_000])
  })

  it('are left out when the game does not have them', () => {
    expect(moveTimes(game('1. e4 e5'))).toBeUndefined()
    expect(moveTimes(game('1. e4 { [%clk 0:00:58] } e5 { [%clk 0:00:58] }', '-'))).toBeUndefined()
    expect(moveTimes(game(''))).toBeUndefined()
  })

  it('read well', () => {
    expect([0, 1234, 9960, 59_400, 59_600, 125_000].map(spoken)).toEqual(['0.0s', '1.2s', '10s', '59s', '1m 00s', '2m 05s'])
    expect(typical([1, 100, 2, 100, 90, 100], 0)).toBe(2)
    expect(typical([5], 1)).toBeUndefined()
  })
})
