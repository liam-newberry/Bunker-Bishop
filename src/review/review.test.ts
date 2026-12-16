/// <reference types="node" />
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { describe, expect, it } from 'vitest'
import { Chess } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
import type { NormalMove } from 'chessops/types'
import { fromUci } from './fixtures'
import { accuracy, analyse, winPercent } from './analyse'
import { classify, isSacrifice, offered, sacrificed, type MoveFacts } from './classify'
import { MATE, createEngine, type Transport } from './engine'

function fakeTransport() {
  const sent: string[] = []
  const t: Transport = { send: (l) => void sent.push(l), onLine: () => {}, close: () => {} }
  return { t, sent }
}

describe('formulas', () => {
  it('matches Lichess', () => {
    expect(winPercent(0)).toBe(50)
    expect(winPercent(100)).toBeCloseTo(59.1, 1)
    expect(winPercent(MATE)).toBeCloseTo(100)
    expect(accuracy(0)).toBeCloseTo(100, 0)
    expect(accuracy(100)).toBe(0)
  })
})

const at = (fen: string) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap()
const quiet: MoveFacts = {
  pos: Chess.default(), move: parseUci('g1f3') as NormalMove, inBook: false, isBest: false,
  winBefore: 50, winAfter: 50, previousDrop: 0, recapture: false,
}
// White's queen takes a pawn that another pawn defends.
const losingQueen = at('4k3/8/4p3/3p4/8/8/8/3QK3 w - - 0 1')

describe('labels', () => {
  it('grades by how much winning chance was lost', () => {
    const drop = (d: number, over: Partial<MoveFacts> = {}) => classify({ ...quiet, winAfter: 50 - d, ...over })
    expect([20, 12, 7, 3, 1].map((d) => drop(d))).toEqual(['blunder', 'mistake', 'inaccuracy', 'good', 'excellent'])
    expect(drop(0, { isBest: true })).toBe('best')
    expect(drop(0, { inBook: true })).toBe('book')
    expect(drop(10, { previousDrop: 20, winBefore: 80 })).toBe('miss')
    expect(drop(30, { previousDrop: 20 })).toBe('blunder')
  })

  it('calls the only good move great, unless it just takes back', () => {
    const only = { ...quiet, isBest: true, winSecond: 30 }
    expect(classify(only)).toBe('great')
    expect(classify({ ...only, recapture: true })).toBe('best')
    expect(classify({ ...only, winSecond: 48 })).toBe('best')
  })

  it('calls a sound sacrifice brilliant', () => {
    const sacrifice = { ...quiet, pos: losingQueen, move: parseUci('d1d5') as NormalMove, isBest: true, winSecond: 40 }
    expect(isSacrifice(sacrifice.pos, sacrifice.move)).toBe(true)
    expect(classify(sacrifice)).toBe('brilliant')
    expect(classify({ ...sacrifice, isBest: false, winAfter: 10 })).toBe('blunder')
    expect(isSacrifice(Chess.default(), parseUci('g1f3') as NormalMove)).toBe(false)
  })

  it('measures a sacrifice from the line the engine expects', () => {
    const move = parseUci('d1d5') as NormalMove
    // Takes a pawn, loses the queen to the other pawn: down 8 points.
    expect(sacrificed(losingQueen, move, ['e6d5', 'e1e2'])).toBe(8)
    // An ordinary trade gives up nothing.
    const trade = at('4k3/8/4p3/3n4/8/1B6/8/4K3 w - - 0 1')
    expect(sacrificed(trade, parseUci('b3d5') as NormalMove, ['e6d5', 'e1e2'])).toBe(0)
    expect(sacrificed(losingQueen, move)).toBe(0) // no line: see `offered`
    expect(offered(losingQueen, move)).toBe(8)
    expect(offered(Chess.default(), parseUci('g1f3') as NormalMove)).toBe(0)
  })

  it('wants a sacrifice to be sound, new, and checked deeper', () => {
    const base = { ...quiet, pos: losingQueen, move: parseUci('d1d5') as NormalMove, isBest: true, winSecond: 40, sacrificed: 8 }
    expect(classify(base)).toBe('brilliant')
    expect(classify({ ...base, unverified: true })).not.toBe('brilliant')
    expect(classify({ ...base, winSecond: 95 })).not.toBe('brilliant') // won anyway
    expect(classify({ ...base, winSecond: 85 })).toBe('brilliant') // a queen is worth noticing
    expect(classify({ ...base, winSecond: 85, sacrificed: 2 })).not.toBe('brilliant')
    expect(classify({ ...base, sacrificed: 1, offered: 2 })).not.toBe('brilliant') // a pawn is not a piece
    // A forced mate is the exception to "won anyway".
    expect(classify({ ...base, winBefore: 100, winSecond: 100, winAfter: 100, mateBefore: 3, mateAfter: 2 })).toBe('brilliant')
  })

  it('does not call taking free material great', () => {
    // The knight on d5 is undefended: taking it is obvious.
    const free = at('4k3/8/8/3n4/8/8/8/3QK3 w - - 0 1')
    const take = { ...quiet, pos: free, move: parseUci('d1d5') as NormalMove, isBest: true, winSecond: 20, winAfter: 80 }
    expect(classify(take)).toBe('best')
  })

  it('treats a thrown-away mate as a miss or worse, and ignores swings that do not matter', () => {
    const lostMate = { ...quiet, winBefore: 100, winAfter: 95, mateBefore: 3, mateAfter: undefined }
    expect(classify(lostMate)).toBe('miss')
    expect(classify({ ...lostMate, winAfter: 70 })).toBe('mistake')
    expect(classify({ ...lostMate, winAfter: 30 })).toBe('blunder')
    expect(classify({ ...lostMate, mateAfter: 4 })).not.toBe('miss') // still mating, just slower
    expect(classify({ ...quiet, winBefore: 99, winAfter: 86 })).toBe('good') // won either way
    expect(classify({ ...quiet, winBefore: 8, winAfter: 0 })).toBe('good') // lost either way
    expect(classify({ ...quiet, winBefore: 60, winAfter: 48, previousDrop: 20 })).toBe('mistake') // no chance to miss
  })

  it('names the opening while the moves are in the book', async () => {
    const reviewed = await analyse(fromUci(['e2e4', 'c7c5', 'f1a6']), { evaluate: async () => ({ cp: 0, best: '' }) }, () => {})
    expect(reviewed.map((m) => m.cls)).toEqual(['book', 'book', expect.not.stringMatching('book')])
    expect(reviewed[1].opening).toContain('Sicilian')
  })
})

describe('engine', () => {
  it('reads scores and mates, ignoring bounds', async () => {
    const { t } = fakeTransport()
    const engine = createEngine(t)
    let result = engine.evaluate('x')
    t.onLine('info depth 9 score cp 34 nodes 1 pv e2e4')
    t.onLine('info depth 10 score cp 900 lowerbound nodes 1')
    t.onLine('bestmove e2e4 ponder e7e5')
    expect(await result).toEqual({ cp: 34, best: 'e2e4', pv: ['e2e4'] })
    result = engine.evaluate('x')
    t.onLine('info depth 9 score mate -3 pv a1a2')
    t.onLine('bestmove a1a2')
    expect((await result).cp).toBe(-MATE)
  })

  it('can search deeper for one position', async () => {
    const { t, sent } = fakeTransport()
    const engine = createEngine(t, 14)
    void engine.evaluate('a')
    void engine.evaluate('b', 20)
    t.onLine('bestmove a1a2')
    await Promise.resolve()
    await Promise.resolve()
    expect(sent.filter((l) => l.startsWith('go'))).toEqual(['go depth 14', 'go depth 20'])
  })

  it('rejects the running search when closed', async () => {
    const engine = createEngine(fakeTransport().t)
    const result = engine.evaluate('x')
    engine.close()
    await expect(result).rejects.toThrow('cancelled')
    await expect(engine.evaluate('x')).rejects.toThrow('cancelled')
  })
})

describe('analyse', () => {
  it('scores a mate without searching it', async () => {
    const searched: string[] = []
    const reviewed = await analyse(
      fromUci(['f2f3', 'e7e5', 'g2g4', 'd8h4']),
      { evaluate: async (fen) => (searched.push(fen), { cp: 0, best: 'a2a3' }) },
      () => {},
    )
    expect(searched).toHaveLength(4)
    expect(reviewed[3]).toMatchObject({ cpWhite: -MATE, winDrop: 0 })
  })

  it('scores a threefold repetition as a draw', async () => {
    const back = ['g1f3', 'g8f6', 'f3g1', 'f6g8']
    const reviewed = await analyse(fromUci([...back, ...back]), { evaluate: async () => ({ cp: 300, best: '' }) }, () => {})
    expect(reviewed[7].cpWhite).toBeCloseTo(0)
  })

  it('finds the blunder with the real Stockfish', { timeout: 60_000 }, async () => {
    const process_ = spawn('node', ['node_modules/stockfish/bin/stockfish-19-lite-single.js'])
    const t: Transport = {
      send: (l) => void process_.stdin.write(`${l}\n`),
      onLine: () => {},
      close: () => void process_.kill(),
    }
    const engine = createEngine(t, 10)
    createInterface({ input: process_.stdout }).on('line', (l) => t.onLine(l))
    try {
      const reviewed = await analyse(fromUci(['f2f3', 'e7e5', 'g2g4', 'd8h4']), engine, () => {})
      expect(reviewed[2].cls).toBe('blunder')
      expect(reviewed[3]).toMatchObject({ cls: 'best', bestUci: 'd8h4' })
    } finally {
      engine.close()
    }
  })
})
