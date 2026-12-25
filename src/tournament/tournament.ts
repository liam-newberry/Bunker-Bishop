// Leagues and cups against the named bots. The other games are decided by rating. No DOM, no files.
import { CHARACTERS } from '../characters/characters'
import type { TimeControl } from '../types'

export const YOU = 'You'
export type Score = 1 | 0.5 | 0 // White's
export interface Match { white: string; black: string; score?: Score }
export const KINDS = {
  League: { about: 'Six players. Everyone plays everyone, so five games for you.', players: 6 },
  Cup: { about: 'Eight players. Lose and you are out; three wins take the cup. A draw is played again.', players: 8 },
  'Grand league': { about: 'You against all twelve bots, one game each.', players: CHARACTERS.length + 1 },
}
export type Kind = keyof typeof KINDS

export interface Event {
  kind: Kind
  date: string // when it began
  control: TimeControl
  elos: Record<string, number> // everyone in it, you too
  rounds: Match[][] // a cup gets its next round when one is over
  file?: string // your game of this round, once saved
}
export interface Past { kind: Kind; date: string; place: number; of: number; winner: string }
export interface Saved { event?: Event; past: Past[] }

/** Whether a saved file can be used as it is. */
export const isSaved = (saved: any): saved is Saved => {
  const isMatch = (m: any) => typeof m?.white === 'string' && typeof m.black === 'string' && [undefined, 0, 0.5, 1].includes(m.score)
  const isPast = (p: any) => p?.kind in KINDS && typeof p.date === 'string' && Number.isInteger(p.place) && Number.isInteger(p.of)
  const isEvent = (e: any) =>
    e?.kind in KINDS && Number.isFinite(e.control?.baseMs) && Number.isFinite(e.control.incrementMs) && Number.isFinite(e.elos?.[YOU]) &&
    Array.isArray(e.rounds) && !!e.rounds.length && e.rounds.every((r: any) => Array.isArray(r) && !!r.length && r.every((m: any) => isMatch(m) && m.white in e.elos && m.black in e.elos)) &&
    e.rounds.flat().some(mine) && (over(e) || !!yourMatch(e)) // the bots never wait for each other
  return Array.isArray(saved?.past) && saved.past.every(isPast) && (saved.event === undefined || isEvent(saved.event))
}

const shuffled = <T>(list: T[], random: () => number) => {
  const all = [...list]
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[all[i], all[j]] = [all[j], all[i]]
  }
  return all
}

/** Everyone meets everyone once: one stays put while the others go round. */
function roundRobin(players: string[]): Match[][] {
  const ring: (string | undefined)[] = players.length % 2 ? [...players, undefined] : [...players]
  const rounds: Match[][] = []
  for (let r = 0; r < ring.length - 1; r++) {
    const round: Match[] = []
    for (let i = 0; i < ring.length / 2; i++) {
      const pair = [ring[i], ring[ring.length - 1 - i]]
      if ((i ? i : r) % 2) pair.reverse()
      if (pair[0] && pair[1]) round.push({ white: pair[0], black: pair[1] })
    }
    rounds.push(round)
    ring.splice(1, 0, ring.pop())
  }
  return rounds
}

const pairs = (players: string[]): Match[] =>
  Array.from({ length: players.length / 2 }, (_, i) => ({ white: players[2 * i], black: players[2 * i + 1] }))

/** `elo` is yours; the bots nearest to it come along. */
export function create(kind: Kind, elo: number, control: TimeControl, date: string, random = Math.random): Event {
  const bots = [...CHARACTERS].sort((a, b) => Math.abs(a.elo - elo) - Math.abs(b.elo - elo)).slice(0, KINDS[kind].players - 1)
  const elos = Object.fromEntries([[YOU, elo], ...bots.map((b) => [b.name, b.elo])])
  const players = shuffled(Object.keys(elos), random)
  return { kind, date, control, elos, rounds: kind === 'Cup' ? [pairs(players)] : roundRobin(players) }
}

/** How a game between two bots went. Even players draw about a third of the time; in a cup someone has to win. */
export function decide(white: number, black: number, cup: boolean, random = Math.random): Score {
  const expected = 1 / (1 + 10 ** ((black - white) / 400))
  const drawn = cup ? 0 : 0.35 * (1 - Math.abs(2 * expected - 1))
  const at = random()
  return at < expected - drawn / 2 ? 1 : at < expected + drawn / 2 ? 0.5 : 0
}

const mine = (m: Match) => m.white === YOU || m.black === YOU
/** The round being played. Undefined once all is over. */
export const roundOf = (event: Event) => event.rounds.findIndex((r) => r.some((m) => m.score === undefined))
export const over = (event: Event) => roundOf(event) < 0
/** Your game of this round, if there is one to play. */
export const yourMatch = (event: Event) => event.rounds[roundOf(event)]?.find((m) => mine(m) && m.score === undefined)

const winner = (m: Match) => (m.score === 1 ? m.white : m.black)

/** Plays the bots' games until it is your turn again, or to the end. */
export function advance(event: Event, random = Math.random): Event {
  const cup = event.kind === 'Cup'
  const rounds = event.rounds.map((r) => r.map((m) => ({ ...m })))
  const next: Event = { ...event, rounds }
  for (;;) {
    const at = roundOf(next)
    if (at >= 0) {
      if (yourMatch(next)) return next
      for (const m of rounds[at]) m.score ??= decide(event.elos[m.white], event.elos[m.black], cup, random)
    }
    if (roundOf(next) >= 0) continue
    const last = rounds[rounds.length - 1]
    if (!cup || last.length === 1) return next
    // Whoever had White now has Black, where that can be.
    rounds.push(pairs(last.map(winner)).map((m) => (m.white === YOU && last.some((l) => l.white === YOU) ? { white: m.black, black: m.white } : m)))
  }
}

/** Your game is over: `score` is yours. A drawn cup game is played again with the colors swapped. */
export function played(event: Event, score: Score, random = Math.random): Event {
  const match = yourMatch(event)
  if (!match) return event
  const { file: _, ...rest } = event
  const again = event.kind === 'Cup' && score === 0.5
  const settled: Match = again
    ? { white: match.black, black: match.white }
    : { ...match, score: match.white === YOU ? score : ((1 - score) as Score) }
  const next = { ...rest, rounds: event.rounds.map((r) => r.map((m) => (m === match ? settled : m))) }
  return again ? next : advance(next, random)
}

export interface Row { name: string; elo: number; played: number; won: number; drawn: number; lost: number; points: number; place: number }

/** The league table: points, then points of those you beat (half for a draw), then wins. Equal on all three is a shared place. */
export function table(event: Event): Row[] {
  const games = event.rounds.flat().filter((m) => m.score !== undefined)
  const got = (name: string) => games.flatMap((m) => (m.white === name ? [{ score: m.score!, rival: m.black }] : m.black === name ? [{ score: 1 - m.score!, rival: m.white }] : []))
  const points = (name: string) => got(name).reduce((sum, g) => sum + g.score, 0)
  const rows = Object.entries(event.elos).map(([name, elo]) => {
    const all = got(name)
    const won = all.filter((g) => g.score === 1).length
    const drawn = all.filter((g) => g.score === 0.5).length
    const tie = all.reduce((sum, g) => sum + g.score * points(g.rival), 0)
    return { name, elo, played: all.length, won, drawn, lost: all.length - won - drawn, points: points(name), key: [points(name), tie, won] }
  })
  const compare = (a: number[], b: number[]) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]
  rows.sort((a, b) => compare(a.key, b.key) || Number(b.name === YOU) - Number(a.name === YOU) || b.elo - a.elo)
  return rows.map(({ key, ...row }) => ({ ...row, place: 1 + rows.filter((r) => compare(r.key, key) < 0).length }))
}

/** How you did, once it is over. Out in a cup's first round of eight is place 5. */
export function result(event: Event): Past {
  const { kind, date } = event
  const of = Object.keys(event.elos).length
  if (kind !== 'Cup') {
    const rows = table(event)
    return { kind, date, of, place: rows.find((r) => r.name === YOU)!.place, winner: rows[0].name }
  }
  const last = [...event.rounds].reverse().find((r) => r.some(mine))!
  const won = winner(last.find(mine)!) === YOU
  return { kind, date, of, place: won ? 1 : last.length + 1, winner: winner(event.rounds[event.rounds.length - 1][0]) }
}
export const placeName = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`)
