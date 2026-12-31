/// <reference types="node" />
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { describe, expect, it, vi } from 'vitest'
import { Chess } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
import type { NormalMove } from 'chessops/types'
import { fromUci } from './fixtures'
import type { GameRecord } from '../types'
import { accuracy, analyse, grade, winPercent } from './analyse'
import { classify, isSacrifice, offered, sacrificed, type MoveFacts } from './classify'
import { MATE, SILENCE_MS, createEngine, type Transport } from './engine'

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

  it('calls every checkmate the best move, whichever the engine had in mind', () => {
    const [fen, uci] = ['7k/5K2/6Q1/8/8/8/8/8 w - - 0 1', 'g6g7']
    const { reviewed, before } = grade({
      fen, uci, next: '7k/5KQ1/8/8/8/8/8/8 b - - 1 1', before: { cp: MATE, mate: 1, best: 'g6h5', pv: ['g6h5'] }, after: { cp: -MATE, best: '' },
      inBook: false, previousDrop: 0,
    })
    expect(reviewed).toMatchObject({ cls: 'best', bestUci: uci, winDrop: 0 })
    expect(before).toMatchObject({ best: uci, pv: [uci] })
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
    expect(classify({ ...lostMate, winAfter: 70 })).toBe('blunder') // the win went with it
    expect(classify({ ...lostMate, mateBefore: 10 })).toBe('good') // hard to see, and still winning
    expect(classify({ ...lostMate, isBest: true })).toBe('best') // the engine's own move is never a miss
    expect(classify({ ...lostMate, winAfter: 30 })).toBe('blunder')
    expect(classify({ ...lostMate, mateAfter: 4 })).not.toBe('miss') // still mating, just slower
    expect(classify({ ...quiet, winBefore: 99, winAfter: 86 })).toBe('good') // won either way
    expect(classify({ ...quiet, winBefore: 8, winAfter: 0 })).toBe('good') // lost either way
    expect(classify({ ...quiet, winBefore: 60, winAfter: 48, previousDrop: 20 })).toBe('mistake') // no chance to miss
  })

  it('does not praise what was forced', () => {
    // From a real game: the knight forks king and rook, so the rook is lost whatever White does.
    const forked = { ...quiet, pos: at('r5k1/8/rp4p1/p1pP3p/2P2P2/5N2/P1PPn3/2K3RR w - - 5 30'), move: parseUci('c1b2') as NormalMove, isBest: true, winSecond: 40, sacrificed: 2, offered: 2 }
    expect(classify({ ...forked, fresh: 0 })).not.toBe('brilliant')
    // Two legal moves, one of them mated: no great find.
    const cornered = { ...quiet, pos: at('r1b2rk1/ppb2Bpp/2p5/4q3/4P3/2N2Q2/PPPB2PP/5R1K b - - 0 18'), move: parseUci('g8h8') as NormalMove, isBest: true, winBefore: 88, winAfter: 88, winSecond: 0 }
    expect(classify(cornered)).toBe('best')
    // Trading queens when yours is attacked.
    const swap = { ...quiet, pos: at('r3kbnr/pp3ppp/2n1p3/q1ppP3/Q1PP1P2/5N2/PP4PP/1RB1KB1R w Kkq - 1 9'), move: parseUci('a4a5') as NormalMove, isBest: true, winSecond: 10 }
    expect(classify(swap)).toBe('best')
  })

  it('shares the work between engines, each taking one stretch of the game', async () => {
    const game = fromUci(['a2a3', 'a7a6', 'h2h3', 'h7h6', 'b2b3', 'b7b6'])
    const asked: string[][] = [[], [], []]
    const engines = asked.map((mine) => ({ evaluate: async (fen: string) => (mine.push(fen), { cp: 0, best: 'x' }) }))
    const progress: number[] = []
    const reviewed = await analyse(game, engines, (done) => progress.push(done))
    expect(reviewed).toHaveLength(6)
    // The last stretch is one short, so its engine takes the end of another.
    expect(asked.map((mine) => mine.length)).toEqual([3, 2, 2])
    expect(new Set(asked.flat()).size).toBe(7)
    expect(asked[0].slice(0, 2)).toEqual(game.moves.slice(0, 2).map((m) => m.fenBefore))
    expect(progress).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('leaves no engine idle while another has work waiting', async () => {
    const game = fromUci(['a2a3', 'a7a6', 'h2h3', 'h7h6', 'b2b3', 'b7b6', 'c2c3', 'c7c6'])
    const counts = [0, 0]
    // The first engine is stuck on its first position until the other has done all the rest.
    let free = () => {}
    const stuck = new Promise<void>((done) => (free = done))
    await analyse(game, [
      { evaluate: async () => (counts[0]++, await stuck, { cp: 0, best: 'x' }) },
      { evaluate: async () => (++counts[1] === 8 && free(), { cp: 0, best: 'x' }) },
    ], () => {})
    expect(counts).toEqual([1, 8])
  })

  it('looks again before calling a move a blunder', async () => {
    // The quick search says 2. h3 loses a lot; the deeper one says it is fine.
    const game = fromUci(['a2a3', 'a7a6', 'h2h3', 'h7h6'])
    const asked: (number | undefined)[] = []
    const reviewed = await analyse(game, {
      evaluate: async (fen, depth) => {
        asked.push(depth)
        return { cp: depth || !fen.includes(' b ') || !fen.includes('P6P') ? 0 : 200, best: '' }
      },
    }, () => {})
    expect(asked).toContain(16)
    expect(reviewed[2].cls).toBe('excellent')
    expect(reviewed[2].after?.cp).toBe(0) // the look it was graded on, not the quick one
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

  it('compares two moves looked at equally deep, when stopped partway', async () => {
    const { t } = fakeTransport()
    const engine = createEngine(t)
    const say = (depth: number, rank: number, rest: string) => t.onLine(`info depth ${depth} seldepth 40 multipv ${rank} score ${rest}`)
    let result = engine.evaluate('x')
    say(26, 1, 'cp 29 nodes 1 pv e2e4 e7e5')
    say(26, 2, 'cp 20 nodes 1 pv d2d4')
    say(27, 1, 'cp 24 nodes 1 pv c2c4 e7e5')
    say(27, 2, 'cp 21 upperbound nodes 1 pv d2d4')
    say(26, 2, 'cp 20 nodes 1 pv d2d4')
    t.onLine('bestmove c2c4')
    expect(await result).toEqual({ cp: 29, second: 20, best: 'e2e4', pv: ['e2e4', 'e7e5'] })
    result = engine.evaluate('only one move')
    say(26, 1, 'cp 5 nodes 1 pv a1a2')
    say(27, 1, 'mate 3 nodes 1 pv a1a2')
    t.onLine('bestmove a1a2')
    expect(await result).toEqual({ cp: MATE, mate: 3, best: 'a1a2', pv: ['a1a2'] })
  })

  it('can search deeper for one position', async () => {
    const { t, sent } = fakeTransport()
    const engine = createEngine(t, 14)
    void engine.evaluate('a')
    void engine.evaluate('b', 20)
    t.onLine('bestmove a1a2')
    await Promise.resolve()
    await Promise.resolve()
    expect(sent.filter((l) => l.startsWith('go'))).toEqual(['go depth 14 nodes 5000000', 'go depth 20 nodes 5000000'] /* a rare position would run for a minute */)
  })

  it('rejects the running search when closed', async () => {
    const engine = createEngine(fakeTransport().t)
    const result = engine.evaluate('x')
    engine.close()
    await expect(result).rejects.toThrow('cancelled')
    await expect(engine.evaluate('x')).rejects.toThrow('cancelled')
  })

  it('gives up on an engine that has gone silent, and only then', async () => {
    vi.useFakeTimers()
    try {
      const { t } = fakeTransport()
      const close = vi.spyOn(t, 'close')
      const engine = createEngine(t)
      let result = engine.evaluate('slow but talking')
      for (let i = 0; i < 5; i++) {
        vi.advanceTimersByTime(SILENCE_MS * 1.5)
        t.onLine('info depth 9 score cp 34 nodes 1 pv e2e4')
      }
      t.onLine('bestmove e2e4')
      expect((await result).cp).toBe(34)
      vi.advanceTimersByTime(SILENCE_MS * 5) // nothing is asked, so nothing is wrong
      expect(close).not.toHaveBeenCalled()
      result = engine.evaluate('silent')
      const end = expect(result).rejects.toThrow('stopped answering')
      vi.advanceTimersByTime(SILENCE_MS * 2)
      await end
      expect(close).toHaveBeenCalledOnce()
    } finally {
      vi.useRealTimers()
    }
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
    const ended = async (result: GameRecord['result']) =>
      (await analyse({ ...fromUci([...back, ...back]), result }, { evaluate: async () => ({ cp: 300, best: '' }) }, () => {}))[7].cpWhite
    expect(await ended('1/2-1/2')).toBeCloseTo(0)
    expect(await ended('*')).toBe(300) // nobody claimed it, so the game goes on
  })

  it('does not praise a move that lets them mate', () => {
    const cls = (before: object) =>
      grade({ fen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', uci: 'g2g4', next: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2', before: { cp: -700, best: 'e2e4', ...before }, after: { cp: 9999, mate: 1, best: 'd8h4' }, inBook: false, previousDrop: 0 }).reviewed.cls
    expect(cls({})).toBe('inaccuracy')
    expect(cls({ mate: -4, cp: -9996 })).toBe('excellent') // mated either way
  })

  it('finds the blunder with the real Stockfish', { timeout: 60_000 }, async () => {
    const process_ = spawn('node', ['node_modules/stockfish/bin/stockfish-19-single.js'])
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
