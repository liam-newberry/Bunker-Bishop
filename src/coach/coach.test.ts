import { describe, expect, it } from 'vitest'
import { Game } from '../game/game'
import { facts, hanging, pair, position, threatensMate } from './facts'
import { comment, headsUp, hints, summary } from './talk'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('facts', () => {
  it('sees a knight fork', () => {
    const f = facts('r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7')
    expect(f.check).toBe(true)
    expect(f.attacked.map((p) => p.role)).toEqual(['king', 'rook'])
  })
  it('sees free and castling moves', () => {
    expect(facts('4k3/8/8/3n4/8/8/8/3QK3 w - - 0 1', 'd1d5')).toMatchObject({ captured: 'knight', free: true })
    expect(facts('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1')).toMatchObject({ castle: true, captured: undefined })
  })
  it('sees development, the centre and passed pawns', () => {
    expect(facts(START, 'g1f3').develops).toBe(true)
    expect(facts(START, 'e2e4').center).toBe(true)
    expect(facts('4k3/8/8/3P4/8/8/8/4K3 w - - 0 1', 'd5d6').passer).toBe(true)
  })
  it('does not count threats by a pinned piece', () => {
    expect(facts('k3r3/8/8/3r4/8/8/4P3/4K3 w - - 0 1', 'e2e4').attacked).toEqual([])
  })
  it('finds loose pieces and mate threats', () => {
    const pos = position('4k3/8/8/3n4/8/8/8/3QK3 b - - 0 1')
    expect(hanging(pos, 'black')).toEqual([{ role: 'knight', square: 'd5' }])
    expect(threatensMate(position('6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1'), 'white')).toBe(true)
    expect(threatensMate(position(START), 'black')).toBe(false)
  })
})

describe('words', () => {
  const even = { cp: 0, best: 'g1f3' }
  it('praises, warns and talks about the other side', () => {
    expect(comment({ fen: START, uci: 'g1f3', cls: 'best', before: even, after: even, ply: 0 })).toContain('knight')
    const fen = '4k3/8/8/3n4/8/8/8/3QK3 w - - 0 1'
    const theirs = comment({ fen, uci: 'd1d5', cls: 'good', before: even, after: even, ply: 0, yours: false })
    expect(theirs).toContain('It wins the knight on d5.')
    const slip = comment({ fen, uci: 'e1f1', cls: 'miss', before: { cp: 10000, best: 'd1d5', mate: 2 }, after: { cp: -900, best: 'd5e3' }, ply: 0, yours: false })
    expect(slip).toContain('They had a forced mate: Qxd5')
  })
  it('does not praise a move that lets in mate, however lost the game was', () => {
    // The Blackburne Shilling trap: 7. Be2 allows Nf3#.
    const fen = 'r1b1kbnr/pppp1Npp/8/8/2BnqP2/8/PPPP1P1P/RNBQKR2 w Qkq - 0 7'
    const said = (mate?: number) => comment({ fen, uci: 'c4e2', cls: 'good', ply: 12, before: { cp: -700, best: 'd1e2', mate }, after: { cp: 10000, mate: 1, best: 'd4f3', pv: ['d4f3'] } })
    expect(said()).toMatch(/^Careful\. This allows Nf3#?, which is checkmate\. Qe2 was stronger\.$/)
    expect(said(-2)).not.toContain('Careful') // nothing helped any more
  })
  it('warns about a loose piece after the bot moves', () => {
    const fen = '4k3/4b3/8/8/8/8/8/R3K3 b - - 0 20'
    expect(headsUp(fen, 'e7b4', '4k3/8/8/8/1b6/8/8/R3K3 w - - 1 21')).toContain('check')
  })
  it('gives a hint in two steps', () => {
    expect(hints(START, 'g1f3')).toEqual(['Look at your knight on g1.', expect.stringContaining('Nf3')])
  })
  it('sums up a game', () => {
    const move = { cpWhite: 0, bestUci: '', winDrop: 30, accuracy: 40, cls: 'blunder' as const }
    expect(summary([move], 0)).toContain('1 blunder')
  })
})

describe('take back', () => {
  const bot = () => {
    const calls: ((uci: string) => void)[] = []
    return {
      calls,
      load: async () => {},
      move: () => new Promise<{ uci: string; probabilities: Record<string, number> }>((done) =>
        calls.push((uci) => done({ uci, probabilities: { [uci]: 1 } }))),
    }
  }
  const options = { playerColor: 'white' as const, playerElo: 1500, botElo: 1500, timeControl: { baseMs: 0, incrementMs: 0 } }

  it('ignores the answer to a move that was undone', async () => {
    const fake = bot()
    const game = new Game(options, fake, () => {}, () => {})
    game.playerMove('e2e4')
    expect(game.takeBack()).toBe(true)
    expect(game.record.moves).toHaveLength(0)
    game.playerMove('d2d4')
    fake.calls[0]('e7e5') // late answer to 1. e4
    await new Promise((done) => setTimeout(done, 600))
    expect(game.record.moves.map((m) => m.san)).toEqual(['d4'])
    fake.calls[1]('d7d5')
    await new Promise((done) => setTimeout(done, 600))
    expect(game.record.moves.map((m) => m.san)).toEqual(['d4', 'd5'])
    expect(game.takeBack()).toBe(true)
    expect(game.record.moves).toHaveLength(0)
    expect(game.takeBack()).toBe(false)
    game.close()
  })
})

it('does not praise the only legal move, though it says what the move does', () => {
  const said = comment({ fen: '8/8/8/8/8/8/5k1r/7K w - - 0 1', uci: 'h1h2', cls: 'best', before: { cp: 0, best: 'h1h2' }, after: { cp: 0, best: '' }, ply: 0 })
  expect(said).toMatch(/^Forced\. It is the only legal move\. .*rook/)
})

it('names two pieces of a kind once', () => {
  expect(pair([{ role: 'king', square: 'e8' }, { role: 'rook', square: 'a8' }])).toBe('the king and the rook')
  expect(pair([{ role: 'rook', square: 'd8' }, { role: 'rook', square: 'h8' }])).toBe('two rooks')
})
