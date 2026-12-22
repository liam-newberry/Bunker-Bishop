import { describe, expect, it } from 'vitest'
import type { Progress } from '../practice/puzzles'
import { answered, choose, LINES, readLine, spot, state, yours } from './lines'
import { OPENINGS } from './openings'

describe('the opening lines', () => {
  it('are all legal, named, and end on your move', () => {
    expect(LINES.length).toBe(OPENINGS.flatMap((o) => o.lines).length)
    for (const line of LINES) {
      expect(line.name).not.toBe('')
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
    expect(new Set(OPENINGS.flatMap((o) => o.lines.map((l) => o.id + l))).size).toBe(LINES.length)
    expect(new Set(OPENINGS.map((o) => o.id)).size).toBe(OPENINGS.length)
  })
  it('write castling the way the board does', () => {
    expect(readLine(OPENINGS[0], 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O').moves.at(-1)!.uci).toBe('e1g1')
  })
  it('say so when a move is illegal', () => {
    expect(() => readLine(OPENINGS[0], 'e4 e5 Ke3')).toThrow('Ke3')
  })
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
