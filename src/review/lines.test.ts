import { describe, expect, it } from 'vitest'
import { MATE, type Transport } from './engine'
import { createLines, parseInfo, scoreText } from './lines'

const info = (rank: number, cp: number, move: string, depth = 9) =>
  `info depth ${depth} seldepth 12 multipv ${rank} score cp ${cp} nodes 9 nps 9 time 1 pv ${move} e7e5`

describe('engine lines', () => {
  it('reads scores and moves, and skips guesses', () => {
    expect(parseInfo(info(2, -35, 'd2d4'))).toEqual({ rank: 1, line: { depth: 9, cp: -35, pv: ['d2d4', 'e7e5'] } })
    expect(parseInfo('info depth 5 multipv 1 score mate -3 nodes 1 pv a2a3')?.line).toMatchObject({ cp: -MATE, mate: -3 })
    expect(parseInfo('info depth 5 multipv 1 score cp 30 lowerbound nodes 1 pv a2a3')).toBeUndefined()
    expect(parseInfo('info string hello')).toBeUndefined()
  })

  it('writes scores from the side of White', () => {
    expect(scoreText({ depth: 1, cp: 120, pv: [] }, false)).toBe('+1.2')
    expect(scoreText({ depth: 1, cp: 120, pv: [] }, true)).toBe('-1.2')
    expect(scoreText({ depth: 1, cp: 3, pv: [] }, true)).toBe('0.0')
    expect(scoreText({ depth: 1, cp: MATE, mate: 2, pv: [] }, true)).toBe('-M2')
    expect(scoreText({ depth: 1, cp: -MATE, mate: -2, pv: [] }, true)).toBe('M2')
  })

  it('never shows one position the lines of another', () => {
    const sent: string[] = []
    const shown: [string, number][] = []
    const t: Transport = { send: (l) => void sent.push(l), onLine: () => {}, close: () => {} }
    const lines = createLines(t, (fen, l) => shown.push([fen, l.length]))
    lines.show('A')
    t.onLine(info(1, 10, 'e2e4'))
    t.onLine(info(2, 5, 'd2d4'))
    lines.show('B')
    lines.show('C') // B was never started
    t.onLine(info(1, 99, 'a2a4')) // still about A
    t.onLine('bestmove e2e4')
    t.onLine(info(1, 10, 'e2e4'))
    t.onLine('bestmove e2e4')
    expect(shown).toEqual([['A', 1], ['A', 2], ['C', 1]])
    expect(sent.filter((l) => /^(position|stop)/.test(l))).toEqual(['position fen A', 'stop', 'position fen C'])
    lines.show()
    lines.show('A') // idle, so it starts at once
    expect(sent[sent.length - 2]).toBe('position fen A')
  })

  it('starts again when the player leaves a position and comes straight back', () => {
    const sent: string[] = []
    const t: Transport = { send: (l) => void sent.push(l), onLine: () => {}, close: () => {} }
    const lines = createLines(t, () => {})
    for (const fen of ['A', 'B', 'A']) lines.show(fen)
    t.onLine('bestmove e2e4')
    expect(sent.filter((l) => l === 'position fen A')).toHaveLength(2)
  })
})
