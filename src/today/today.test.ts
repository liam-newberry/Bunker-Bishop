import { describe, expect, it } from 'vitest'
import { today as dayNumber } from '../practice/puzzles'
import type { GameRecord } from '../types'
import { calendar, dayOf, daysWith, longest, streak, tasks, type Found } from './today'

describe('days', () => {
  it('reads dates the way the calendar counts them', () => {
    expect(dayOf('2026.12.25')).toBe(dayNumber(new Date(2026, 11, 25, 23, 59)))
    expect(dayOf('????.??.??')).toBeUndefined()
  })
  it('takes days from old games only up to where counting began', () => {
    const eve = dayOf('2026.12.24')!
    expect(daysWith(new Set([eve + 1]), ['2026.12.24', '2026.12.25'])).toEqual(new Set([eve + 1, eve]))
    expect(daysWith(new Set([eve - 5, eve + 1]), ['2026.12.24'])).toEqual(new Set([eve - 5, eve + 1]))
    expect(daysWith(new Set(), ['2026.12.24', '????.??.??'])).toEqual(new Set([eve]))
  })
  it('counts days in a row, and waits for today', () => {
    expect(streak(new Set([7, 8, 9, 10]), 10)).toBe(4)
    expect(streak(new Set([7, 8, 9]), 10)).toBe(3)
    expect(streak(new Set([7, 8]), 10)).toBe(0)
    expect(longest(new Set([1, 2, 3, 7, 8]))).toBe(3)
    expect(longest(new Set())).toBe(0)
  })
  it('lays out whole weeks from Monday', () => {
    const friday = dayOf('2026.12.25')!
    const all = calendar(new Set([friday]), friday)
    expect(all).toHaveLength(35)
    expect(new Date(all[0].day * 86_400_000).getUTCDay()).toBe(1)
    expect(all.findIndex((d) => d.today)).toBe(32)
    expect(all.filter((d) => d.done)).toHaveLength(1)
    expect(all.filter((d) => d.later)).toHaveLength(2)
  })
})

describe('tasks', () => {
  const day = dayOf('2026.12.25')!
  const game = { date: '2026.12.25', white: 'You', black: 'Bot Pip (600)', result: '1-0' } as GameRecord
  const none: Found = { games: [], dailyDone: false, mistakes: { due: 0, all: 0, checked: 0 }, lines: { due: 0, started: 0 } }
  it('start undone for someone new', () => expect(tasks(none, day).some((t) => t.done)).toBe(false))
  it('are done when nothing is left', () => {
    const all = tasks({ games: [game], dailyDone: true, mistakes: { due: 0, all: 3, checked: 3 }, lines: { due: 0, started: 2 } }, day)
    expect(all.every((t) => t.done)).toBe(true)
    expect(all[0].about).toBe('1 game today, 1 won.')
  })
  it('tell checked games without mistakes from games not checked', () => {
    const say = (checked: number) => tasks({ ...none, mistakes: { due: 0, all: 0, checked } }, day).find((t) => t.id === 'improve')
    expect(say(4)).toBeUndefined() // the plan has a button for that
    expect(say(5)).toMatchObject({ done: false, button: 'Check more' })
  })
  it('say what is waiting', () => {
    const [play, , improve, openings] = tasks({ ...none, games: [{ ...game, date: '2026.12.24' }], unfinished: 'Rosie', mistakes: { due: 1, all: 3, checked: 3 }, lines: { due: 2, started: 2 } }, day)
    expect(play).toMatchObject({ done: false, button: 'Carry on', about: 'Your game with Rosie is waiting.' })
    expect(improve.about).toBe('1 position from your own games is ready.')
    expect(openings.about).toBe('2 lines to review.')
  })
})
