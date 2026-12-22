// A board that plays one puzzle at a time: the other side's moves, yours, and whether they are right.
import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import { normalizeMove, type Chess } from 'chessops/chess'
import { chessgroundDests } from 'chessops/compat'
import { makeFen } from 'chessops/fen'
import { makeSanAndPlay } from 'chessops/san'
import type { Color } from 'chessops/types'
import { opposite, parseSquare, parseUci } from 'chessops/util'
import { position } from '../coach/facts'
import '../game/game.css'
import { playMove } from '../sound'
import { solves, type Puzzle } from './puzzles'

export interface SolverEvents {
  /** Your turn to find the move numbered `step`. */
  ready: (puzzle: Puzzle, step: number) => void
  /** Once a puzzle: true if you solved it unaided, false at the first wrong move or help. */
  scored: (puzzle: Puzzle, solved: boolean) => void
  /** A move of yours, the one numbered `step`, was right, or wrong. */
  moved: (san: string, right: boolean, step: number) => void
  /** The line is finished. `shown` if you were shown the answer. */
  done: (puzzle: Puzzle, shown: boolean) => void
}

const key = (uci: string, from: number) => uci.slice(from, from + 2) as Key

export function createSolver(host: HTMLElement, on: SolverEvents) {
  host.innerHTML = `<div class="board"></div>
    <dialog><form method="dialog" class="cg-wrap promote">
      ${[['q', 'queen'], ['r', 'rook'], ['b', 'bishop'], ['n', 'knight']].map(([v, role]) => `<button value="${v}" aria-label="${role}"><piece class="${role}"></piece></button>`).join('')}
    </form></dialog>`
  const picker = host.querySelector('dialog')!
  const ground = Chessground(host.querySelector<HTMLElement>('.board')!, { movable: { free: false, events: { after: (from, to) => void answer(from, to) } } })
  let puzzle: Puzzle | undefined
  let pos: Chess
  let side: Color // yours
  let step = 0 // the next move of the line
  let last = ''
  let scored = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const later = (ms: number, then: () => void) => {
    clearTimeout(timer)
    timer = setTimeout(then, ms)
  }

  function draw(open: boolean, shown = pos, move = last) {
    ground.set({
      fen: makeFen(shown.toSetup()), turnColor: shown.turn, check: shown.isCheck(),
      lastMove: move ? [key(move, 0), key(move, 2)] : [],
      movable: { color: open ? shown.turn : undefined, dests: open ? (chessgroundDests(shown) as Map<Key, Key[]>) : new Map() },
    })
  }

  function play(uci: string) {
    const san = makeSanAndPlay(pos, normalizeMove(pos, parseUci(uci)!))
    last = uci
    step++
    ground.setAutoShapes([])
    playMove(san)
    draw(false)
    return san
  }

  function mark(solved: boolean) {
    if (scored) return
    scored = true
    on.scored(puzzle!, solved)
  }

  const open = () => {
    draw(true)
    on.ready(puzzle!, step)
  }

  async function answer(from: Key, to: Key) {
    const current = puzzle!
    let uci: string = from + to
    if (pos.board.getRole(parseSquare(from)!) === 'pawn' && (to[1] === '1' || to[1] === '8')) {
      for (const piece of picker.querySelectorAll('piece')) {
        piece.classList.remove('white', 'black')
        piece.classList.add(pos.turn)
      }
      picker.returnValue = ''
      picker.showModal()
      await new Promise((done) => picker.addEventListener('close', done, { once: true }))
      if (current !== puzzle) return
      if (!picker.returnValue) return draw(true)
      uci += picker.returnValue
    }
    if (solves(pos, uci, current.moves[step])) {
      const san = play(uci)
      const over = step >= current.moves.length || pos.isCheckmate()
      if (over) mark(true)
      on.moved(san, true, step - 1)
      if (over) return on.done(current, false)
      return later(450, () => {
        play(current.moves[step])
        open()
      })
    }
    // Show the wrong move for a moment, then put it back.
    const wrong = pos.clone()
    const san = makeSanAndPlay(wrong, normalizeMove(wrong, parseUci(uci)!))
    playMove(san)
    draw(false, wrong, uci)
    mark(false)
    on.moved(san, false, step)
    later(800, () => draw(true))
  }

  return {
    /** The other side makes the first move, unless `mine` says you do. */
    load(next: Puzzle, wait = 600, mine = false) {
      clearTimeout(timer)
      if (picker.open) picker.close()
      puzzle = next
      pos = position(next.fen)
      side = mine ? pos.turn : opposite(pos.turn)
      step = 0
      last = ''
      scored = false
      // Turn first: a redraw still waiting from before the turn would use up the next arrows on the old board.
      ground.set({ orientation: side, animation: { enabled: false } })
      ground.setAutoShapes([])
      draw(false)
      ground.set({ animation: { enabled: true } })
      if (mine) return open()
      later(wait, () => {
        play(next.moves[0])
        open()
      })
    },
    /** Points at the piece to move, or with `whole` at the move itself. `looks` are more arrows, such as "c5e6". */
    hint(whole = false, looks: string[] = []) {
      if (!puzzle || pos.turn !== side) return
      mark(false)
      ground.setAutoShapes([{ orig: key(puzzle.moves[step], 0), ...(whole && { dest: key(puzzle.moves[step], 2) }), brush: 'green' }, ...looks.map((l) => ({ orig: key(l, 0), dest: key(l, 2), brush: 'blue' }))])
    },
    /** Plays the rest of the line. */
    show() {
      if (!puzzle) return
      mark(false)
      const current = puzzle
      const next = () => {
        play(current.moves[step])
        if (step >= current.moves.length) on.done(current, true)
        else later(800, next)
      }
      draw(false)
      later(200, next)
    },
    /** Freezes the board. */
    stop() {
      clearTimeout(timer)
      if (puzzle) draw(false)
      puzzle = undefined
      if (picker.open) picker.close()
    },
    close() {
      clearTimeout(timer)
      puzzle = undefined
      if (picker.open) picker.close()
      ground.destroy()
    },
  }
}
