import { describe, expect, it } from 'vitest'
import type { Progress } from '../practice/puzzles'
import { answered, choose, LINES, named, readLines, readMoves, spot, state, yours } from './lines'
import { OPENINGS } from './openings'

describe('the opening lines', () => {
  it('are all legal, explained, and end on your move', () => {
    expect(LINES.length).toBe(OPENINGS.flatMap((o) => o.lines).length)
    for (const line of LINES) {
      expect([line.name, yours(line).filter((m) => !m.why).map((m) => m.san)]).toEqual([line.name, []])
      expect(yours(line).at(-1)).toBe(line.moves.at(-1))
    }
  })
  it('never ask for two different moves in one position', () => {
    const answers = new Map<string, string>()
    for (const line of LINES)
      for (const move of yours(line)) {
        const id = spot(line, move)
        expect([id, answers.get(id) ?? move.san]).toEqual([id, move.san])
        answers.set(id, move.san)
      }
  })
  it('have no line twice, and no two openings with one id', () => {
    expect(new Set(OPENINGS.flatMap((o) => o.lines.map((l) => o.id + readMoves(l.line).map((m) => m.san)))).size).toBe(LINES.length)
    for (const o of OPENINGS) expect(new Set(o.lines.map((l) => l.name)).size).toBe(o.lines.length)
    expect(new Set(OPENINGS.map((o) => o.id)).size).toBe(OPENINGS.length)
  })
  it('write castling the way the board does', () => {
    expect(readMoves('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O').at(-1)!.uci).toBe('e1g1')
  })
  it('say so when a move is illegal', () => {
    expect(() => readMoves('e4 e5 Ke3')).toThrow('Ke3')
  })
  it('share the reason for a move', () => {
    const [a, b] = readLines({ ...OPENINGS[0], lines: [{ name: 'a', about: '', line: 'e4 {Center.} e5' }, { name: 'b', about: '', line: 'e4 c5 {Side.}' }] })
    expect([a, b].map((l) => l.moves.map((m) => m.why))).toEqual([['Center.', undefined], ['Center.', 'Side.']])
  })
  it('keep other ways to play apart from the main lines', () => {
    const [main, alt] = [LINES.find((l) => !l.alt)!, LINES.find((l) => l.alt)!]
    expect(spot(main, main.moves[0])).toBe('italian rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -') // as saved since beta 1
    expect(spot(alt, alt.moves[0])).toContain(`italian/${alt.alt} `)
  })
  it('find the named variations, by a legal way there', () => {
    for (const o of OPENINGS) {
      const all = named(o)
      expect(all.length).toBeGreaterThan(5)
      for (const v of all) readMoves(v.moves.map((m) => m.san).join(' '))
    }
    expect(named(OPENINGS[0]).map((v) => v.name)).toContain('Italian Game: Evans Gambit')
  }, 60_000)
})

describe('progress', () => {
  const day = 100
  const [one, two] = LINES // both Italian, with the same first moves
  const all = (line = one, from: Progress = {}, right = true, on = day) =>
    yours(line).reduce((p, m) => answered(p, spot(line, m), right, on), from)

  it('counts shared moves once a day', () => {
    const done = all(two, all(one))
    expect(done[spot(one, one.moves[0])].level).toBe(1)
    expect(all(one, done, true, day + 1)[spot(one, one.moves[0])].level).toBe(2)
  })
  it('starts a missed move over, even one that was not due', () => {
    const id = spot(one, one.moves[0])
    const missed = answered(answered({}, id, true, day), id, false, day)
    expect(missed[id]).toEqual({ level: 0, due: day + 1 })
    // Trying again today does not undo that.
    expect(answered(missed, id, true, day)).toBe(missed)
  })
  it('goes from new to resting to due to learned', () => {
    expect(state(one, {}, day)).toBe('new')
    const done = all()
    expect([state(one, done, day), state(one, done, day + 1), state(two, done, day)]).toEqual(['resting', 'due', 'new'])
    expect(state(one, all(one, done, true, day + 1), day + 1)).toBe('learned')
  })
  it('picks what is due, then new, then anything but the last', () => {
    const done = all(two)
    expect(choose([one, two], {}, day)).toBe(one)
    expect(choose([one, two], done, day)).toBe(one)
    expect(choose([one, two], done, day + 1)).toBe(two)
    expect(choose([one, two], all(one, done), day, one, () => 0)).toBe(two)
    expect(choose([one], all(one), day, one)).toBe(one)
  })
})
