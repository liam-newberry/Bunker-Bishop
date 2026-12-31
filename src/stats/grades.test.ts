import { expect, test } from 'vitest'
import { phaseGrades, TIERS } from '../review/phases'
import type { GameRecord, MoveClass } from '../types'
import type { Entry } from './breakdown'
import { PARTS, usualGrades } from './grades'
import { gradesHtml } from './gradesView'

/** Oldest first, as you would play them. */
const games = (label: string, ...steps: number[]) => steps.map((step) => ({ summary: { grades: { [label]: TIERS[step] } } }) as unknown as Entry).reverse()
const only = (...steps: number[]) => usualGrades(games('Clock', ...steps)).parts[0]
const ten = (a: number, b = a) => Array.from({ length: 10 }, (_, i) => (i % 2 ? a : b))

test('knows every part that gets a grade', () => {
  const game = { moves: [], timeControl: { baseMs: 0, incrementMs: 0 }, white: 'You', black: 'Bot (1500)', result: '*', date: '' } as GameRecord
  expect(phaseGrades([], game, 'white', 0).map((g) => g.label)).toEqual(PARTS)
})

test('calls a grade usual after five games, going by the last ten', () => {
  expect(only(2, 2, 2, 2)).toMatchObject({ count: 4, usual: undefined })
  expect(only(1, 2, 2, 2, 3).usual).toBe('good')
  expect(only(...ten(5), ...ten(0))).toMatchObject({ usual: 'great', count: 20, latest: Array(10).fill('great') })
  expect(only(5, 0).latest).toEqual(['blunder', 'great'])
})

test('sees a trend only in a change that luck would not make', () => {
  expect(only(...ten(4), ...ten(2).slice(1)).trend).toBeUndefined() // nineteen
  expect(only(...ten(4), ...ten(2)).trend).toBe('up')
  expect(only(...ten(1, 2), ...ten(3, 4)).trend).toBe('down')
  expect(only(...ten(2), ...ten(2)).trend).toBe('same')
  expect(only(...ten(0, 5), ...ten(0, 3)).trend).toBe('same') // a step better, but all over the place
})

test('names the lowest part, but not when nothing is low', () => {
  const both = (a: number, b: number) => usualGrades([...games('Clock', ...ten(a)), ...games('Tactics', ...ten(b))]).weakest
  expect(both(3, 4)).toBe('Tactics')
  expect(both(1, 2)).toBeUndefined()
  expect(usualGrades(games('Clock', 5, 5)).weakest).toBeUndefined() // too few games
})

test('shows nothing without grades, and never what a damaged file says', () => {
  expect(gradesHtml([{ summary: { accuracy: 80 } } as Entry])).toBe('')
  expect(gradesHtml([{ summary: { grades: { Clock: '<img src=x>' as MoveClass, '<b>': 'best' } } } as unknown as Entry])).toBe('')
  expect(gradesHtml(games('Clock', ...ten(4)))).toMatch(/Your lowest lately: <b>Clock/)
})
