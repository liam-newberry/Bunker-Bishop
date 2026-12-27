import { expect, it } from 'vitest'
import { countOf } from '../saved'
import type { GameRecord, ReviewedMove } from '../types'
import { labelOf } from './classify'

const CHECK = 'rnbqkbnr/ppppp1pp/8/5p1Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2' // only g6 is legal
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const PROMOTING = '8/P6k/8/8/8/8/5q2/7K w - - 0 1' // one square to go to, but four pieces to choose from

it('shows the only legal move as forced', () => {
  expect(labelOf('best', CHECK)).toBe('forced')
  expect(labelOf('best', START)).toBe('best')
  expect(labelOf('best', PROMOTING)).toBe('best')
  expect(labelOf('book', CHECK)).toBe('book') // only what would have been "best"
})

it('does not count a forced move as a best one', () => {
  const game = { white: 'Bot', black: 'You', moves: [{ fenBefore: START }, { fenBefore: CHECK }, { fenBefore: START }, { fenBefore: START }] } as GameRecord
  const best = () => ({ cls: 'best' }) as ReviewedMove
  expect(countOf(game, [best(), best(), best(), best()], 'best')).toBe(1)
})
