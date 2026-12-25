// Positions from Lichess puzzles (CC0), whose themes say what the right answer is.
import { describe, expect, it } from 'vitest'
import { praise, sacrifice, cause } from './explain'
import { motif } from './motifs'
import { position } from '../coach/facts'
import { purpose } from './quiet'

const named = (fen: string, line: string) => motif(position(fen), line.split(' '))

describe('ideas', () => {
  it.each([
    ['fork', '4rrk1/1b1p1ppp/pNn5/5q2/1pB5/1P1Q1N2/5KPP/3R3R b - - 7 20', 'f5c5 f2g3 c5b6', 'forks the king and the knight on b6'],
    ['fork', 'r3k2r/pp2q3/2p4b/5p2/3Q2pp/2N5/PPPR2PP/R3N1K1 b kq - 2 21', 'h6e3 g1f1 e3d4', 'forks the king and the queen on d4'],
    ['later', '4rrk1/p4pp1/2pR3p/4n3/6Pq/4B1QP/PPP2P2/4R1K1 b - - 4 20', 'h4g3 f2g3 e5f3 g1f2 f3e1', 'sets up Nf3+, forking the king and the rook on e1'],
    ['pin', '2r2rk1/1p3p1p/p3b1q1/3p1R2/3P2P1/1P5P/P2Q2R1/6K1 w - - 5 33', 'f5g5 f7f6 g5g6', 'pins the queen on g6 to the king'],
    ['pinned', 'R7/5r1k/1p6/2pPp3/2P1Pn2/7R/5Nr1/5K2 b - - 1 48', 'f4h3 f1g2 h3f2', 'wins the rook on h3, because the knight on f2 is pinned'],
    ['discovered', 'r4rk1/5p1p/2p2Ppq/p2pP3/5n2/4Q2P/PPP5/2KR1BR1 b - - 7 27', 'f4e2 c1d2 h6e3 d2e3 e2g1', 'uncovers an attack on the queen on e3 from the queen'],
    ['mate', 'rnb2rk1/1p3ppp/p7/8/P2R4/1QP4P/B4PP1/qN4K1 w - - 0 19', 'b3f7 f8f7 d4d8', 'forces mate on the back rank in 2'],
    ['promotion', 'Bn6/p2k2pp/bp6/8/8/N2p4/PP2RPPP/5K1R b - - 0 19', 'd3d2 g2g3 d2d1q', 'clears the way for a new queen'],
  ])('names a %s', (kind, fen, line, text) => {
    expect(named(fen, line)).toMatchObject({ kind, text })
  })

  it('stays quiet when nothing is won', () => {
    expect(named('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e2e4 e7e5 g1f3 b8c6')).toBeUndefined()
    // A "fork" by a knight that is simply taken.
    expect(named('r3k3/2q5/8/1N6/8/8/8/4K3 w - - 0 1', 'b5c7')?.kind).toBe('hanging')
    expect(named('r1b1k3/8/3q4/1N6/8/8/8/4K3 w - - 0 1', 'b5c7 d6c7')).toBeUndefined()
  })

  it('copes with castling and a line that does not fit', () => {
    expect(named('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1 e8e7')).toBeUndefined()
    expect(named('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'a1a8')).toBeUndefined()
  })
})

describe('calm moves', () => {
  it.each([
    ['rnbqk1nr/ppp3pp/8/b2pB3/3P4/2P2N2/PP1N2PP/R2QKB1R b KQkq - 0 9', 'g8f6', 'protects the pawn on g7'],
    ['r7/1pp2k2/p6n/7p/5P2/3P1bKP/PRP5/8 b - - 1 31', 'f3c6', 'moves the bishop out of danger'],
    ['4rrk1/ppp3pp/2p5/3bN3/3P3q/2P5/PP1NQ1P1/R4RK1 w - - 10 21', 'f1f8', 'trades rooks'],
    ['r2qk2r/p1p1bppp/b1pp1n2/4p3/4P3/3P1N1P/PPP2PP1/RNBQ1RK1 w kq - 1 8', 'b2b3 f6d7 c2c4', 'gets ready for c4'],
  ])('%s %s', (fen, line, text) => expect(purpose(fen, line.split(' '))).toBe(text))

  it('sees a take-back', () => {
    const fen = 'rnbqkb1r/ppp2ppp/8/3p4/4n3/2P2N2/PPP1BPPP/R1BQK2R b KQkq - 0 7'
    expect(purpose(fen, ['e4c3'], 'c3')).toBe('takes back the pawn')
  })
  it('counts each piece a pawn can become as a choice', () => {
    expect(purpose('8/P7/8/8/8/1k6/3n4/K7 w - - 0 1', ['a7a8q'])).not.toBe('is the only legal move')
  })
})

describe('sentences', () => {
  // Morphy's Opera Game, 10. Nxb5: the sacrifice the review used to miss.
  const opera = 'rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10'
  it('explains a sacrifice', () => {
    const after = { cp: -250, best: 'c6b5', pv: 'c6b5 c4b5 b8d7 e1c1 a8d8 d1d7'.split(' ') }
    expect(sacrifice(opera, 'c3b5', after)).toMatch(/^You give up the knight for 2 pawns/)
  })
  it('counts the mate in a sound move', () => {
    expect(praise('8/8/8/8/8/5K2/R7/7k w - - 0 1', 'a2a8', { cp: -10000, best: 'h1h2', mate: -2 })).toBe('It forces mate in 3.')
  })
  it('sorts mistakes by what went wrong', () => {
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    expect(cause(fen, 'd1g4', { cp: 30, best: 'e4d5' }, { cp: 800, best: 'c8g4' })).toEqual({ how: 'allowed', kind: 'hanging' })
    expect(cause('4k3/8/8/3n4/8/8/8/3QK3 w - - 0 1', 'e1e2', { cp: 600, best: 'd1d5' }, { cp: 0, best: 'd5c7' })).toEqual({ how: 'missed', kind: 'hanging' })
  })
})
