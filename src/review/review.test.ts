/// <reference types="node" />
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { describe, expect, it } from 'vitest'
import { fromUci } from './fixtures'
import { accuracy, analyse, classify, winPercent } from './analyse'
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
    expect([classify(20, false), classify(12, false), classify(7, false), classify(1, true), classify(1, false)])
      .toEqual(['blunder', 'mistake', 'inaccuracy', 'best', 'good'])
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
    expect(await result).toEqual({ cp: 34, best: 'e2e4' })
    result = engine.evaluate('x')
    t.onLine('info depth 9 score mate -3 pv a1a2')
    t.onLine('bestmove a1a2')
    expect((await result).cp).toBe(-MATE)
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
