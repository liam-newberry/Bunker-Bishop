import { describe, expect, it } from 'vitest'
import { fromPgn, toPgn } from './pgn'

const LICHESS = `[Event "Rated Blitz game"]
[White "a"]
[Black "b"]
[Result "1-0"]
[TimeControl "180+2"]

1. e4 { [%eval 0.2] [%clk 0:03:00] } e5 { [%clk 0:02:58] } 2. Nf3 Nc6 3. Bc4 Nf6 4. O-O { [%clk 0:02:50] } 1-0`

describe('pgn', () => {
  it('reads a Lichess game', () => {
    const game = fromPgn(LICHESS)
    expect(game.timeControl).toEqual({ baseMs: 180_000, incrementMs: 2000 })
    expect(game.result).toBe('1-0')
    expect(game.moves[1]).toMatchObject({ uci: 'e7e5', san: 'e5', clockMs: 178_000, elapsedMs: 0 })
    expect(game.moves[6]).toMatchObject({ uci: 'e1g1', san: 'O-O', clockMs: 170_000 })
  })

  it('survives a round trip', () => {
    const game = fromPgn(LICHESS)
    game.moves[0] = { ...game.moves[0], clockMs: 3_599_960, elapsedMs: 1234 }
    const back = fromPgn(toPgn(game))
    expect(back.moves[0].clockMs).toBeCloseTo(3_599_960, -3)
    expect(back.moves[0].elapsedMs).toBeCloseTo(1234, -2)
    expect({ ...back, moves: back.moves.slice(1) }).toEqual({ ...game, date: back.date, moves: game.moves.slice(1) })
    expect(toPgn(game)).not.toContain('[FEN')
  })

  it('keeps a custom starting position', () => {
    const game = fromPgn('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 *')
    expect(fromPgn(toPgn(game)).moves[0].fenBefore).toBe(game.moves[0].fenBefore)
  })

  it('loads moves with no clock comments', () => {
    expect(fromPgn('1. d4 d5 *').moves.map((m) => [m.clockMs, m.elapsedMs])).toEqual([[0, 0], [0, 0]])
  })

  it('round-trips a game with no moves and an increment-only clock', () => {
    const game = fromPgn('[Result "0-1"]\n\n0-1')
    game.timeControl = { baseMs: 0, incrementMs: 2000 }
    expect(fromPgn(toPgn(game))).toEqual(game)
  })

  it('reads variations, comments and a second game', () => {
    const text = '[Event "x"]\n\n1. e4 $1 (1. d4 (1. c4) d5) e5 ; note\n2. Nf3!? *\n\n[Event "y"]\n\n1. zz *'
    expect(fromPgn(text).moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3'])
  })

  it('rejects bad files with a clear message', () => {
    expect(() => fromPgn('')).toThrow('No chess')
    expect(() => fromPgn('not a chess file')).toThrow(/No chess|read/)
    expect(() => fromPgn('1. e4 e5 2. e9 *')).toThrow('e9')
    expect(() => fromPgn('1. e4 e5 2. Ke3 *')).toThrow('Illegal move Ke3')
    expect(() => fromPgn('[Variant "Atomic"]\n\n1. e4 *')).toThrow('variant')
    expect(() => fromPgn(`1. e4 {${'x'.repeat(1024 * 1024)}} *`)).toThrow('1 MB')
  })
})
