/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MOVE_COUNT, POSITIONS, TOKENS, decode, encode, losing, sample, thinkMs } from './encode'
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
    // The only position there is fills all eight places.
    expect(tokens.filter((t, i) => t && i % TOKENS < TOKENS - 3)).toHaveLength(32 * POSITIONS)
    expect(index(START, 'e2e4')).toBe(square('e2') * 64 + square('e4'))
  })

  it('shows black the board as if it were white', () => {
    const black = START.replace(' w ', ' b ')
    expect(encode(black).tokens).toEqual(encode(START).tokens)
    expect(index(black, 'e7e5')).toBe(index(START, 'e2e4'))
  })

  it('shows the last eight positions, each as whoever was to move saw it, and the clock', () => {
    const after = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    const { tokens } = encode(after, [START], { baseMs: 180_000, incrementMs: 2000, leftMs: 90_000 })
    const at = (name: string, n: number, kind: number) => tokens[square(name) * TOKENS + n * 12 + kind]
    expect([at('e2', 0, 0), at('e2', 6, 0), at('e4', 6, 0)]).toEqual([1, 1, 0]) // before 1. e4, White to move
    expect([at('e7', 7, 6), at('e5', 7, 6)]).toEqual([0, 1]) // after it, seen by Black: their pawn is on "e5"
    expect([...tokens.slice(TOKENS - 3, TOKENS)].map((t) => +t.toFixed(2))).toEqual([1.8, 0.02, 0.9])
    const long = Array.from({ length: 30 }, () => START)
    expect(encode(after, long).tokens).toEqual(encode(after, long.slice(-7)).tokens)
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

it('draws a thinking time in the range of the answer drawn', () => {
  const sure = (answer: number) => Float32Array.from({ length: 30 }, (_, i) => (i === answer ? 100 : 0))
  expect([0, 10, 20, 29].map((answer) => Math.round(thinkMs(sure(answer), () => 0.5)))).toEqual([500, 1122, 11220, 89125])
  expect(thinkMs(sure(3), () => 0.9999999)).toBeLessThanOrEqual(1000)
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

const MODEL = 'public/maia3/maia3.onnx'
describe.skipIf(!existsSync(MODEL))('the real model', () => {
  it('plays a normal opening at 1500', { timeout: 60_000 }, async () => {
    const run = await loadModel(readFileSync(MODEL))
    for (const fen of [START, 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1']) {
      const { tokens, moves } = encode(fen)
      const ranked = Object.entries(decode((await run(tokens, 1500, 1500)).moves, moves)).sort((a, b) => b[1] - a[1])
      console.log(ranked.slice(0, 4).map(([m, p]) => `${m} ${(p * 100).toFixed(0)}%`).join(', '))
      expect(fen === START ? ['e2e4', 'd2d4'] : ['e7e5', 'c7c5', 'e7e6']).toContain(ranked[0][0])
    }
  })

  it('hurries when its clock is low', { timeout: 60_000 }, async () => {
    const run = await loadModel(readFileSync(MODEL))
    const fen = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - - 0 7'
    const typical = async (leftMs: number) => {
      const { time } = await run(encode(fen, [], { baseMs: 300_000, incrementMs: 0, leftMs }).tokens, 1500, 1500)
      return thinkMs(time, () => 0.5)
    }
    const [calm, rushed] = [await typical(250_000), await typical(6_000)]
    console.log(`thinks ${calm.toFixed(0)} ms with time, ${rushed.toFixed(0)} ms without`)
    expect(rushed).toBeLessThan(calm * 0.7)
  })

  it('knows when a game is lost', { timeout: 60_000 }, async () => {
    const run = await loadModel(readFileSync(MODEL))
    const queens = async (fen: string) => losing((await run(encode(fen).tokens, 1500, 1500)).result)
    expect(await queens('3qk3/ppp2ppp/8/8/8/8/PPP2PPP/4K3 w - - 0 25')).toBeGreaterThan(0.95) // a queen down
    expect(await queens('3qk3/ppp2ppp/8/8/8/8/PPP2PPP/4K3 b - - 0 25')).toBeLessThan(0.05)
  })
})
