import { describe, expect, it } from 'vitest'
import { advance, create, decide, over, played, result, roundOf, table, YOU, yourMatch, type Event, type Kind, type Score } from './tournament'

const clock = { baseMs: 300_000, incrementMs: 0 }
/** The same "random" numbers every time. */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const make = (kind: Kind, seed = 5) => advance(create(kind, 1250, clock, '2026.12.25', dice(seed)), dice(seed))
function playAll(event: Event, score: Score, seed = 5) {
  const random = dice(seed)
  let games = 0
  while (yourMatch(event)) (event = played(event, score, random)), games++
  return { event, games }
}

describe('leagues', () => {
  it('bring the bots nearest your rating', () => {
    const { elos } = make('League')
    expect(Object.keys(elos)).toHaveLength(6)
    expect(elos).toMatchObject({ You: 1250, Ziggy: 1200, Flint: 1300, Rosie: 1000 })
  })
  it.each([['League', 5], ['Grand league', 12]] as const)('%s: everyone meets everyone once', (kind, games) => {
    for (const seed of [1, 2, 3]) {
      const { event } = playAll(make(kind, seed), 1, seed)
      const met = event.rounds.flat().map((m) => [m.white, m.black].sort().join())
      const n = Object.keys(event.elos).length
      expect(new Set(met).size).toBe((n * (n - 1)) / 2)
      expect(met).toHaveLength((n * (n - 1)) / 2)
      const mine = event.rounds.flat().filter((m) => [m.white, m.black].includes(YOU))
      expect(mine).toHaveLength(games)
      expect(Math.abs(mine.filter((m) => m.white === YOU).length - games / 2)).toBeLessThanOrEqual(1.5) // fair colors
      for (const round of event.rounds) expect(new Set(round.flatMap((m) => [m.white, m.black])).size).toBe(round.length * 2)
    }
  })
  it('are won by winning every game', () => {
    const { event } = playAll(make('League'), 1)
    expect(over(event)).toBe(true)
    expect(result(event)).toMatchObject({ place: 1, of: 6, winner: YOU })
    expect(table(event)[0]).toMatchObject({ name: YOU, played: 5, won: 5, points: 5 })
    expect(table(event).reduce((sum, r) => sum + r.points, 0)).toBe(15)
  })
  it('put a player who loses every game last', () => expect(result(playAll(make('League'), 0).event).place).toBe(6))
  it('share a place when nothing separates two players', () => {
    const event: Event = { ...make('League'), elos: { You: 1, Pip: 2, Rosie: 3 }, rounds: [[{ white: 'You', black: 'Rosie', score: 1 }, { white: 'Pip', black: 'Rosie', score: 1 }, { white: 'You', black: 'Pip', score: 0.5 }]] }
    expect(table(event).map((r) => [r.name, r.place])).toEqual([['You', 1], ['Pip', 1], ['Rosie', 3]])
  })
})

describe('cups', () => {
  it('take three wins', () => {
    const { event, games } = playAll(make('Cup'), 1)
    expect(games).toBe(3)
    expect(event.rounds.map((r) => r.length)).toEqual([4, 2, 1])
    expect(result(event)).toMatchObject({ place: 1, winner: YOU })
  })
  it('go on without you when you lose', () => {
    const { event, games } = playAll(make('Cup'), 0)
    expect(games).toBe(1)
    expect(over(event)).toBe(true)
    expect(result(event).place).toBe(5)
    expect(result(event).winner).not.toBe(YOU)
  })
  it('replay a draw with the colors swapped', () => {
    const event = { ...make('Cup'), file: 'a.pgn' }
    const before = yourMatch(event)!
    const next = played(event, 0.5)
    expect(yourMatch(next)).toEqual({ white: before.black, black: before.white })
    expect(roundOf(next)).toBe(0)
    expect(next.file).toBeUndefined()
  })
})

it('lets the stronger bot win more often', () => {
  const random = dice(9)
  const all = Array.from({ length: 2000 }, () => decide(1600, 1200, false, random))
  expect(all.reduce((a: number, b) => a + b, 0) / 2000).toBeCloseTo(0.909, 1)
  expect(Array.from({ length: 500 }, () => decide(1500, 1500, true, random))).not.toContain(0.5)
})
