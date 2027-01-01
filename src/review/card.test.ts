import { expect, it } from 'vitest'
import { cardOf, placed } from './card'
import { fromUci } from './fixtures'
import type { Label } from './classify'

const played = fromUci(['f2f3', 'e7e5', 'g2g4', 'd8h4'])
const game = { ...played, moves: played.moves.map((m, i) => (i === 3 ? { ...m, san: 'Qh4#' } : m)), white: 'You', black: 'Bot Pip (600)', result: '0-1' as const }
const labels: Label[] = ['good', 'book', 'blunder', 'best']

it('counts each side’s grades and uses your name', () => {
  const card = cardOf(game, labels, { white: '41.0', black: '99.0' }, { black: 900 } as never, 'Barnes Opening', 'Sam')
  expect(card.white).toMatchObject({ name: 'Sam', accuracy: '41.0', rating: undefined, counts: { good: 1, blunder: 1, best: 0 } })
  expect(card.black).toMatchObject({ name: 'Bot Pip (600)', rating: 900, counts: { best: 1, good: 0 } })
  expect(card).toMatchObject({ headline: 'Bot Pip (600) won by checkmate', result: '0 – 1' })
})

it('counts by who moved, when Black moved first', () => {
  const later = { ...game, moves: game.moves.slice(1) }
  const card = cardOf(later, labels.slice(1), { white: '', black: '' }, undefined, '', 'Sam')
  expect([card.white.counts.blunder, card.black.counts.best]).toEqual([1, 1])
})

it('says how games without a winner ended', () => {
  const end = (result: '1/2-1/2' | '*') => cardOf({ ...game, result }, labels, { white: '', black: '' }, undefined, '', 'Sam').headline
  expect([end('1/2-1/2'), end('*')]).toEqual(['Draw', 'Unfinished game'])
})

it('says so when there is nothing to count', () => {
  const note = (all: Label[]) => cardOf(game, all, { white: '–', black: '–' }, undefined, '', 'Sam').note
  expect(note(['book', 'book', 'book', 'forced'])).toContain('opening theory')
  expect(note(labels)).toBeUndefined()
})

it('turns the board round for Black', () => {
  const king = (turned: boolean) => placed('4k3/8/8/8/8/8/8/K7 w - - 0 1', turned).find((p) => p.color === 'white')
  expect(king(false)).toMatchObject({ x: 0, y: 7 })
  expect(king(true)).toMatchObject({ x: 7, y: 0 })
})
