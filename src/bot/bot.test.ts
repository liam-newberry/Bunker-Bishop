/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MOVE_COUNT, decode, encode, sample } from './encode'
import { loadModel } from './model'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const uciList = (fen: string) => encode(fen).moves.map((m) => m.uci)
const index = (fen: string, uci: string) => encode(fen).moves.find((m) => m.uci === uci)?.index
const square = (name: string) => name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8

describe('encode', () => {
  it('lists each legal move once, inside the model range', () => {
    const { moves, tokens } = encode(START)
    expect(moves).toHaveLength(20)
    expect(new Set(moves.map((m) => m.index)).size).toBe(20)
    expect(moves.every((m) => m.index < MOVE_COUNT)).toBe(true)
    expect(tokens.reduce((a, b) => a + b)).toBe(32)
    expect(index(START, 'e2e4')).toBe(square('e2') * 64 + square('e4'))
  })

  it('shows black the board as if it were white', () => {
    const black = START.replace(' w ', ' b ')
    expect(encode(black).tokens).toEqual(encode(START).tokens)
    expect(index(black, 'e7e5')).toBe(index(START, 'e2e4'))
  })

  it('writes castling as the king moving two squares', () => {
    const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
    expect(uciList(fen)).toEqual(expect.arrayContaining(['e1g1', 'e1c1']))
    expect(uciList(fen)).not.toContain('e1h1')
    expect(index(fen.replace(' w ', ' b '), 'e8g8')).toBe(index(fen, 'e1g1'))
  })

  it('numbers all four promotions for both colors', () => {
    // b-file to a-file: 4096 + (1 * 8 + 0) * 4
    expect(index('r3k3/1P6/8/8/8/8/8/4K3 w - - 0 1', 'b7a8q')).toBe(4128)
    expect(index('r3k3/1P6/8/8/8/8/8/4K3 w - - 0 1', 'b7a8n')).toBe(4131)
    expect(index('4k3/8/8/8/8/8/1p6/R3K3 b - - 0 1', 'b2a1q')).toBe(4128)
  })

  it('includes en passant', () => {
    expect(uciList('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1')).toContain('e5d6')
  })
})

describe('decode and sample', () => {
  it('gives legal moves probabilities that sum to 1', () => {
    const { moves } = encode(START)
    const logits = Float32Array.from({ length: MOVE_COUNT }, (_, i) => i % 7)
    const probabilities = decode(logits, moves)
    expect(Object.keys(probabilities)).toHaveLength(20)
    expect(Object.values(probabilities).reduce((a, b) => a + b)).toBeCloseTo(1)
  })

  it('samples by probability and skips very unlikely moves', () => {
    const p = { a: 0.595, b: 0.4, c: 0.005 }
    expect(sample(p, 0)).toBe('a')
    expect(sample(p, 0.7)).toBe('b')
    expect(sample(p, 0.9999)).toBe('b')
    expect(sample({ a: 0.001, b: 0.001 }, 0.9)).toBe('b')
  })
})

const MODEL = 'public/maia3/maia3_simplified.onnx'
describe.skipIf(!existsSync(MODEL))('the real model', () => {
  it('plays a normal opening at 1500', { timeout: 60_000 }, async () => {
    const run = await loadModel(readFileSync(MODEL))
    for (const fen of [START, 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1']) {
      const { tokens, moves } = encode(fen)
      const ranked = Object.entries(decode(await run(tokens, 1500, 1500), moves)).sort((a, b) => b[1] - a[1])
      console.log(ranked.slice(0, 4).map(([m, p]) => `${m} ${(p * 100).toFixed(0)}%`).join(', '))
      expect(fen === START ? ['e2e4', 'd2d4'] : ['e7e5', 'c7c5', 'e7e6']).toContain(ranked[0][0])
    }
  })
})
