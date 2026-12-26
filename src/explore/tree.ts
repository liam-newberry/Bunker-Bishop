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

/** `next` holds the moves tried from here: the main one first, then the side lines. */
export interface Step { fen: string; uci?: string; san?: string; next: Step[] }

export const position = (fen: string) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap()

/** The position in a pasted FEN, tidied. Throws a message to show. */
export function readFen(text: string): string {
  const setup = parseFen(text.trim())
  if (setup.isErr) throw new Error('That is not a position in FEN form.')
  const pos = Chess.fromSetup(setup.value)
  if (pos.isErr) throw new Error('That position is not possible in chess.')
  return makeFen(pos.value.toSetup())
}

/** From this step to the end of its line. */
export function onward(step: Step): Step[] {
  const line = [step]
  while (line.at(-1)!.next.length) line.push(line.at(-1)!.next[0])
  return line
}

/** Every line from the start to its end, the main one first. */
function allLines(root: Step): string[][] {
  const lines: string[][] = []
  const waiting: Step[][] = [[root]]
  while (waiting.length) {
    const path = waiting.pop()!
    const { next } = path.at(-1)!
    if (!next.length) lines.push(path.slice(1).map((s) => s.uci!))
    for (const step of [...next].reverse()) waiting.push([...path, step])
  }
  return lines
}

/** A line of moves on screen, `steps`, and the others tried. Going back and playing something else begins a side line. */
export function createTree(start = INITIAL_FEN) {
  let steps: Step[] = [{ fen: start, next: [] }]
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
      // The same move again just steps forward.
      if (steps[at + 1]?.fen !== fen) {
        const { next } = steps[at]
        let step = next.find((s) => s.fen === fen)
        if (!step) next.push((step = { fen, uci, san, next: [] }))
        steps = [...steps.slice(0, at + 1), ...onward(step)]
      }
      at++
      return true
    },
    /** Puts the last of these steps on screen, whichever line it is in. */
    show(path: Step[]) {
      steps = [...path.slice(0, -1), ...onward(path.at(-1)!)]
      at = path.length - 1
    },
    /** Takes out the move on screen and all that follows it. */
    cut() {
      if (!at) return
      const { next } = steps[at - 1]
      next.splice(next.indexOf(steps[at]), 1)
      this.show(steps.slice(0, at))
    },
    go(to: number) { at = Math.max(0, Math.min(steps.length - 1, to)) },
    reset(fen = INITIAL_FEN) {
      steps = [{ fen, next: [] }]
      at = 0
    },
    /** All of it, to be kept. */
    get board(): Board {
      const lines = allLines(steps[0])
      return { start: steps[0].fen, moves: steps.slice(1).map((s) => s.uci!), at, ...(lines.length > 1 && { lines }) }
    },
    /** Puts a kept board back. Stops at a move that doesn't fit, and throws if the start doesn't.
     *  Says whether all of it came back. */
    open({ start, moves, at: shown, lines = [] }: Board): boolean {
      this.reset(readFen(start))
      let whole = true
      for (const line of [...lines, moves]) {
        at = 0
        if (!line.every((uci) => this.play(uci))) whole = false
      }
      this.go(shown)
      return whole
    },
    /** The last named opening reached on the way here. */
    get opening() {
      for (let i = at; i >= 0; i--) if (book[key(steps[i].fen)]) return book[key(steps[i].fen)]
      return ''
    },
  }
}
