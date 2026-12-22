import { describe, expect, it } from 'vitest'
import { position } from '../coach/facts'
import { DRILLS, ended, HOLD, play, slipped, type Drill } from './drills'

const find = (id: string) => DRILLS.find((d) => d.id === id)!
/** How the drill stands with this position on the board. */
const at = (d: Drill, fen: string, { cp, seen = 1, mine = 1 }: { cp?: number; seen?: number; mine?: number } = {}) =>
  ended(d, position(d.fen), position(fen), seen, mine, cp)

describe('the endgames', () => {
  it('are possible positions, each listed once and not over yet', () => {
    expect(new Set(DRILLS.map((d) => d.id)).size).toBe(DRILLS.length)
    for (const d of DRILLS) expect([d.id, position(d.fen).isEnd(), at(d, d.fen, { cp: 200 })]).toEqual([d.id, false, undefined])
  })
})

describe('when an endgame is over', () => {
  const [queen, race, hold, edge, reti, rook] = ['kq-k', 'race', 'kp-hold', 'queen-edge', 'reti', 'rook-pawn-win'].map(find)
  it('wins by checkmate, not by stalemate', () => {
    expect(at(queen, '4k3/4Q3/4K3/8/8/8/8/8 b - - 0 1')).toMatchObject({ won: true })
    expect(at(queen, '4k3/8/Q3K3/8/8/8/8/8 b - - 0 1')).toBeUndefined()
    expect(at(queen, 'k7/2Q5/8/8/8/8/8/4K3 b - - 0 1')).toMatchObject({ won: false, text: 'Stalemate: a draw.' })
  })
  it('needs the mate itself where that is the lesson', () => {
    expect(at(queen, '4k3/8/4K3/8/8/8/8/7Q w - - 0 1', { cp: 10_000 })).toBeUndefined()
  })
  it('ends a pawn win once a new queen has survived the reply', () => {
    const fen = 'Q7/8/5k2/8/8/8/8/7K'
    expect(at(race, `${fen} b - - 0 1`)).toBeUndefined()
    expect(at(race, `${fen} w - - 0 1`)).toBeUndefined() // Stockfish hasn't looked yet
    expect(at(race, `${fen} w - - 0 1`, { cp: 900 })).toMatchObject({ won: true })
  })
  it('ends a win once only their king is left', () => {
    expect(at(rook, '7R/8/8/8/2k5/8/3K4/8 w - - 0 1', { cp: 450 })).toMatchObject({ won: true })
    expect(at(rook, '8/8/8/8/2kp4/8/8/3K4 w - - 0 1', { cp: 0 })).toBeUndefined() // the rook is gone too
  })
  it('holds a draw by the rules or by lasting long enough', () => {
    expect(at(edge, '8/8/8/4K3/8/1Q6/p7/k7 b - - 0 1')).toMatchObject({ won: true, text: 'Stalemate: a draw.' })
    expect(at(edge, '8/8/8/4K3/8/4Q3/p7/k7 b - - 0 1')).toBeUndefined()
    expect(at(hold, hold.fen, { seen: 3 })).toMatchObject({ won: true })
    expect(at(hold, hold.fen, { cp: -10, mine: HOLD })).toMatchObject({ won: true })
    expect(at(hold, hold.fen, { cp: -400, mine: HOLD })).toBeUndefined() // lost, only not yet over
    expect(at(find('kr-k'), find('kr-k').fen, { seen: 3 })).toMatchObject({ won: false })
  })
  it('fails a draw when they queen, unless you do too', () => {
    expect(at(hold, '4Q3/8/8/8/3K4/8/2k5/8 b - - 0 1', { cp: -900 })).toMatchObject({ won: false })
    expect(at(reti, '2K5/8/k1P5/8/8/8/8/7q w - - 0 1', { cp: 0 })).toBeUndefined()
  })
  it('knows when a move gave the result away', () => {
    expect([slipped('win', 450, 0), slipped('win', 190, 180), slipped('win', 0, 0)]).toEqual([true, false, false])
    expect([slipped('draw', -20, -400), slipped('draw', -70, -110), slipped('draw', -500, -900)]).toEqual([true, false, false])
  })
  it('plays a pawn on to a queen', () => {
    expect(play('8/P7/8/8/8/8/8/k6K w - - 0 1', 'a7a8q')).toEqual({ fen: 'Q7/8/8/8/8/8/8/k6K b - - 0 1', san: 'a8=Q+' })
  })
})
