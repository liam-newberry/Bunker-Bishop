/// <reference types="node" />
// Famous games with well-known sacrifices, reviewed from saved Stockfish answers (see famous/).
// To save new answers: REGEN=1 npx vitest run src/review/famous.test.ts
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Chess } from 'chessops/chess'
import { makeFen } from 'chessops/fen'
import { makeSan, parseSan } from 'chessops/san'
import { makeUci } from 'chessops/util'
import type { GameRecord, MoveClass } from '../types'
import { analyse } from './analyse'
import { createEngine, type Evaluation, type Transport } from './engine'

const REGEN = !!process.env.REGEN
const FILE = 'src/review/famous/evals.json'

/** [name, moves, [move number + side, expected]] with 'w'/'b' for who moved. */
const GAMES: { name: string; san: string; expect: Record<string, MoveClass | 'not-brilliant'> }[] = [
  {
    name: 'Opera Game (Morphy, 1858)',
    san: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
    expect: { '16w': 'brilliant', '17w': 'not-brilliant', '5w': 'not-brilliant' },
  },
  {
    name: 'Game of the Century (Byrne-Fischer, 1956)',
    san: 'Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1 Be6 Bxb6 Bxc4+ Kg1 Ne2+ Kf1 Nxd4+ Kg1 Ne2+ Kf1 Nc3+ Kg1 axb6 Qb4 Ra4 Qxb6 Nxd1 h3 Rxa2 Kh2 Nxf2 Re1 Rxe1 Qd8+ Bf8 Nxe1 Bd5 Nf3 Ne4 Qb8 b5 h4 h5 Ne5 Kg7 Kg1 Bc5+ Kf1 Ng3+ Ke1 Bb4+ Kd1 Bb3+ Kc1 Ne2+ Kb1 Nc3+ Kc1 Rc2#',
    expect: { '17b': 'brilliant' },
  },
  {
    name: 'Evergreen Game (Anderssen-Dufresne, 1852)',
    san: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6 Re1 Nge7 Ba3 b5 Qxb5 Rb8 Qa4 Bb6 Nbd2 Bb7 Ne4 Qf5 Bxd3 Qh5 Nf6+ gxf6 exf6 Rg8 Rad1 Qxf3 Rxe7+ Nxe7 Qxd7+ Kxd7 Bf5+ Ke8 Bd7+ Kf8 Bxe7#',
    expect: { '21w': 'brilliant' },
  },
  {
    name: 'Reti-Tartakower, 1910',
    san: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+ Kxd8 Bg5+ Kc7 Bd8#',
    expect: { '9w': 'brilliant', '11w': 'not-brilliant' },
  },
  {
    name: 'Peruvian Immortal (Canal, 1934)',
    san: 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Nf3 Bg4 Bf4 e6 h3 Bxf3 Qxf3 Bb4 Be2 Nd7 a3 O-O-O axb4 Qxa1+ Kd2 Qxh1 Qxc6+ bxc6 Ba6#',
    expect: { '13w': 'brilliant', '14w': 'not-brilliant' },
  },
  {
    name: 'Gold Coins (Levitsky-Marshall, 1912)',
    san: 'd4 e6 e4 d5 Nc3 c5 Nf3 Nc6 exd5 exd5 Be2 Nf6 O-O Be7 Bg5 O-O dxc5 Be6 Nd4 Bxc5 Nxe6 fxe6 Bg4 Qd6 Bh3 Rae8 Qd2 Bb4 Bxf6 Rxf6 Rad1 Qc5 Qe2 Bxc3 bxc3 Qxc3 Rxd5 Nd4 Qh5 Ref8 Re5 Rh6 Qg5 Rxh3 Rc5 Qg3',
    expect: { '23b': 'brilliant' },
  },
  {
    name: 'Polish Immortal (Glucksberg-Najdorf, 1929)',
    san: 'd4 f5 c4 Nf6 Nc3 e6 Nf3 d5 e3 c6 Bd3 Bd6 O-O O-O Ne2 Nbd7 Ng5 Bxh2+ Kh1 Ng4 f4 Qe8 g3 Qh5 Kg2 Bg1',
    expect: { '13b': 'brilliant' },
  },
  {
    name: 'Kasparov-Topalov, 1999',
    san: 'e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 f3 b5 Nge2 Nbd7 Bh6 Bxh6 Qxh6 Bb7 a3 e5 O-O-O Qe7 Kb1 a6 Nc1 O-O-O Nb3 exd4 Rxd4 c5 Rd1 Nb6 g3 Kb8 Na5 Ba8 Bh3 d5 Qf4+ Ka7 Rhe1 d4 Nd5 Nbxd5 exd5 Qd6 Rxd4 cxd4 Re7+ Kb6 Qxd4+ Kxa5 b4+ Ka4 Qc3 Qxd5 Ra7 Bb7 Rxb7 Qc4 Qxf6 Kxa3 Qxa6+ Kxb4 c3+ Kxc3 Qa1+ Kd2 Qb2+ Kd1 Bf1 Rd2 Rd7 Rxd7 Bxc4 bxc4 Qxh8 Rd3 Qa8 c3 Qa4+ Ke1 f4 f5 Kc1 Rd2 Qa7',
    expect: { '24w': 'brilliant', '9w': 'not-brilliant' },
  },
  {
    name: 'Immortal Game (Anderssen-Kieseritzky, 1851)',
    san: 'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#',
    expect: { '22w': 'brilliant' },
  },
]

function record(name: string, san: string): GameRecord {
  const pos = Chess.default()
  const moves = san.split(' ').map((token) => {
    const move = parseSan(pos, token)
    if (!move) throw new Error(`${name}: cannot play ${token} after ${pos.fullmoves}`)
    const fenBefore = makeFen(pos.toSetup())
    const text = makeSan(pos, move)
    const uci = makeUci(move)
    pos.play(move)
    return { uci: text.startsWith('O-O') ? castle(uci, pos.turn === 'black') : uci, san: text, fenBefore, clockMs: 0, elapsedMs: 0 }
  })
  return { moves, timeControl: { baseMs: 0, incrementMs: 0 }, white: 'w', black: 'b', result: '*', date: '2026.01.01' }
}

/** chessops writes castling as the king taking its rook. */
function castle(uci: string, white: boolean) {
  const rank = white ? '1' : '8'
  return uci.slice(2, 3) > 'e' ? `e${rank}g${rank}` : `e${rank}c${rank}`
}

describe('famous sacrifices', () => {
  for (const game of GAMES)
    it(game.name, { timeout: 600_000 }, async () => {
      const saved: Record<string, Evaluation> = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}
      let engine: ReturnType<typeof createEngine> | undefined
      if (REGEN) {
        const child = spawn('node', ['node_modules/stockfish/bin/stockfish-19-lite-single.js'])
        const t: Transport = { send: (l) => void child.stdin.write(`${l}\n`), onLine: () => {}, close: () => void child.kill() }
        engine = createEngine(t, 14)
        createInterface({ input: child.stdout }).on('line', (l) => t.onLine(l))
      }
      const source = {
        async evaluate(fen: string, depth?: number) {
          const key = depth ? `${fen}@${depth}` : fen
          if (!(key in saved)) {
            if (!engine) throw new Error(`no saved answer for ${key}`)
            saved[key] = await engine.evaluate(fen, depth)
          }
          return saved[key]
        },
      }
      const reviewed = await analyse(record(game.name, game.san), source, () => {})
      engine?.close()
      if (REGEN) {
        writeFileSync(FILE, JSON.stringify(saved))
        const rec = record(game.name, game.san)
        console.log(game.name + '\n' + rec.moves.map((m, i) => `${Math.floor(i / 2) + 1}${i % 2 ? 'b' : 'w'} ${m.san} ${reviewed[i].cls}`).filter((l) => process.env.ALL || /brilliant|great/.test(l)).join('\n'))
      }
      for (const [at, want] of Object.entries(game.expect)) {
        const ply = (parseInt(at) - 1) * 2 + (at.endsWith('b') ? 1 : 0)
        if (want === 'not-brilliant') expect(reviewed[ply].cls, at).not.toBe('brilliant')
        else expect(reviewed[ply].cls, at).toBe(want)
      }
    })
})
