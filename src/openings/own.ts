// Lines you saved yourself, and where your games leave the lines you know.
import { games, type movesAt, type Side, type Tally } from '../explore/mine'
import { key } from '../game/opening'
import { jsonFile } from '../jsonFile'
import { readMoves, yours, type Line, type Move } from './lines'
import type { Opening } from './openings'

export interface Own { id: string; name: string; side: Side; moves: string; note: string }

export const ownFile = jsonFile<Own[]>('own-openings.json', 'own openings', (saved) =>
  Array.isArray(saved) && saved.every((o) => [o?.id, o?.name, o?.moves, o?.note].every((s) => typeof s === 'string') && ['white', 'black'].includes(o.side)))

/** Stands in for the opening your own lines belong to. */
const group = (side: Side): Opening => ({ id: 'own', name: 'Your lines', side, idea: '', goal: '', plans: [], watch: '', roots: [], named: [], lines: [] })
export const OWN = { white: group('white'), black: group('black') }

/** Leaves out any that can't be read. */
export const ownLines = (all: Own[]): Line[] =>
  all.flatMap((own) => {
    try {
      const line = { opening: OWN[own.side], name: own.name, about: own.note, alt: own.id, moves: readMoves(own.moves) }
      return yours(line).length ? [line] : []
    } catch {
      return []
    }
  })

/** The moves to save: they end on yours, as there is nothing to learn after that. Empty if none is yours. */
export function trimmed(sans: string[], side: Side): string[] {
  const mine = side === 'white' ? 1 : 0
  return sans.slice(0, sans.length % 2 === mine ? sans.length : Math.max(0, sans.length - 1))
}

/** The newest first. The same moves replace the ones saved before, and what you learned stays. */
export function keep(all: Own[], line: Omit<Own, 'id'>, id: string): Own[] {
  const same = (o: Own) => o.side === line.side && o.moves === line.moves
  return [{ ...line, id: all.find(same)?.id ?? id }, ...all.filter((o) => !same(o))]
}

/** A move you play in your games where the lines you know have another. */
export interface Stray { line: Line; step: number; played: Tally }

/** The most frequent first. Your first move only chooses an opening, so it never counts. */
export function strays(lines: Line[], at: (side: Side, fen: string) => ReturnType<typeof movesAt>): Stray[] {
  const known = new Map<string, { line: Line; step: number; move: Move; sans: Set<string> }>()
  for (const line of lines)
    for (const move of yours(line).slice(1)) {
      const id = `${line.opening.side} ${key(move.fenBefore)}`
      const there = known.get(id)
      if (there) there.sans.add(move.san)
      else known.set(id, { line, step: line.moves.indexOf(move), move, sans: new Set([move.san]) })
    }
  return [...known.values()]
    .flatMap(({ line, step, move, sans }) => at(line.opening.side, move.fenBefore).filter((t) => !sans.has(t.san)).map((played) => ({ line, step, played })))
    .sort((a, b) => games(b.played) - games(a.played))
}
