// The moves tried on the analysis board. No DOM.
import { Chess, normalizeMove } from 'chessops/chess'
import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen'
import { makeSanAndPlay } from 'chessops/san'
import { parseUci } from 'chessops/util'
import type { NormalMove } from 'chessops/types'
import data from '../review/book.json'
import type { Board } from './boards'

const book = data as Record<string, string>
const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

export interface Step { fen: string; uci?: string; san?: string }

export const position = (fen: string) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap()

/** The position in a pasted FEN, tidied. Throws a message to show. */
export function readFen(text: string): string {
  const setup = parseFen(text.trim())
  if (setup.isErr) throw new Error('That is not a position in FEN form.')
  const pos = Chess.fromSetup(setup.value)
  if (pos.isErr) throw new Error('That position is not possible in chess.')
  return makeFen(pos.value.toSetup())
}

/** One line of moves. Going back and playing something else replaces what followed. */
export function createTree(start = INITIAL_FEN) {
  let steps: Step[] = [{ fen: start }]
  let at = 0
  return {
    get steps() { return steps },
    get at() { return at },
    get now() { return steps[at] },
    /** Returns false for an illegal move. */
    play(uci: string): boolean {
      const pos = position(steps[at].fen)
      const parsed = parseUci(uci)
      if (!parsed || !('from' in parsed)) return false
      const move = normalizeMove(pos, parsed) as NormalMove
      if (!pos.isLegal(move)) return false
      const san = makeSanAndPlay(pos, move)
      const fen = makeFen(pos.toSetup())
      // The same move again just steps forward and keeps the rest.
      if (steps[at + 1]?.fen !== fen) steps = [...steps.slice(0, at + 1), { fen, uci, san }]
      at++
      return true
    },
    go(to: number) { at = Math.max(0, Math.min(steps.length - 1, to)) },
    reset(fen = INITIAL_FEN) {
      steps = [{ fen }]
      at = 0
    },
    /** All of it, to be kept. */
    get board(): Board {
      return { start: steps[0].fen, moves: steps.slice(1).map((s) => s.uci!), at }
    },
    /** Puts a kept board back. Stops at a move that doesn't fit, and throws if the start doesn't.
     *  Says whether all of it came back. */
    open({ start, moves, at: shown }: Board): boolean {
      this.reset(readFen(start))
      for (const uci of moves) if (!this.play(uci)) break
      this.go(shown)
      return steps.length === moves.length + 1
    },
    /** The last named opening reached on the way here. */
    get opening() {
      for (let i = at; i >= 0; i--) if (book[key(steps[i].fen)]) return book[key(steps[i].fen)]
      return ''
    },
  }
}
