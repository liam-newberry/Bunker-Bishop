import { expect, it } from 'vitest'
import { createEngine, type Transport } from './engine'
import { explain, lineSan } from './explain'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

it('writes engine lines the normal way, castling included', () => {
  expect(lineSan(START, ['e2e4', 'e7e5', 'g1f3'])).toEqual(['e4', 'e5', 'Nf3'])
  expect(lineSan('4k3/8/8/8/8/8/8/4K2R w K - 0 1', ['e1g1'])).toEqual(['O-O'])
})

it('gives only reasons it can show', () => {
  // White's queen steps where a pawn takes it.
  const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
  expect(explain(fen, 'd1g4', { cp: 30, best: 'e4d5' }, { cp: 800, best: 'c8g4' })).toMatch(/allows Bxg4, which wins the queen on g4/)
  expect(explain(START, 'a2a3', { cp: 30, best: 'e2e4' }, { cp: 0, best: 'e7e5' })).toBe('e4 was stronger: it takes space in the middle.')
  expect(explain(START, 'f2f3', { cp: 30, best: 'e2e4' }, { cp: 10000, best: 'e7e5', mate: 3 })).toMatch(/mate in 3/)
})

it('says what a costly quiet move led to', () => {
  const fen = 'r3k2r/ppqn1ppp/1np5/6P1/4Pp1P/2N1Q2B/PPP5/2KR3R w kq - 0 16'
  const best = { cp: -46, best: 'e3f2', pv: ['e3f2'] }
  expect(explain(fen, 'e3f3', best, { cp: 259, best: 'd7e5', pv: ['d7e5'] })).toBe('Qf2 was stronger: it moves the queen out of danger. The best answer is Ne5, which attacks the queen on f3.')
  // Nothing plain to point at: who is better now. And nothing at all after a small slip.
  expect(explain(START, 'a2a3', { cp: 30, best: 'e2e4' }, { cp: 150, best: 'a7a6' })).toBe('e4 was stronger: it takes space in the middle. Now Black is clearly better.')
  expect(explain(START, 'a2a3', { cp: 30, best: 'e2e4' }, { cp: 40, best: 'a7a6' })).toBe('e4 was stronger: it takes space in the middle.')
})

it('never hands one search the other search\'s answer', async () => {
  const sent: string[] = []
  const transport: Transport = { send: (l) => sent.push(l), onLine: () => {}, close: () => {} }
  const engine = createEngine(transport)
  const first = engine.evaluate('one')
  const second = engine.evaluate('two')
  transport.onLine('info depth 1 score cp 10 pv e2e4')
  transport.onLine('bestmove e2e4')
  expect((await first).cp).toBe(10)
  await new Promise((r) => setTimeout(r))
  expect(sent).toContain('position fen two')
  transport.onLine('info depth 1 score mate 2 pv d2d4')
  transport.onLine('bestmove d2d4')
  expect(await second).toMatchObject({ best: 'd2d4', mate: 2, pv: ['d2d4'] })
})
