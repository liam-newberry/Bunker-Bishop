// Practice: your own mistakes, back on the board, to find the move you missed.
import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import { chessgroundDests } from 'chessops/compat'
import { makeFen } from 'chessops/fen'
import { makeSanAndPlay } from 'chessops/san'
import { normalizeMove } from 'chessops/chess'
import { parseSquare, parseUci } from 'chessops/util'
import { position } from '../coach/facts'
import '../game/game.css'
import { lineSan, praise } from '../review/explain'
import { createLive } from '../review/live'
import { solves } from '../review/retry'
import '../review/review.css'
import { askPromotion } from '../promote'
import { playMove } from '../sound'
import { trained } from '../today/store'
import { today, type Puzzle } from './puzzles'
import { keepAnswer } from './store'
import './practice.css'

const ROUND = 10

/** `list` is what to practice, in order. Call the returned function before removing it. */
export function mountPractice(root: HTMLElement, list: Puzzle[], done: () => void) {
  const round = list.slice(0, ROUND)
  root.innerHTML = `
    <div class="review practice">
      <div class="column"><div class="board" data-id="board"></div></div>
      <div class="panel report">
        <button data-id="leave">‹ Improve</button>
        <small data-id="count"></small>
        <h3 data-id="ask"></h3>
        <p data-id="about"></p>
        <p class="verdict" data-id="verdict" role="status"></p>
        <div class="tools">
          <button data-id="hint">Hint</button>
          <button data-id="answer">Show answer</button>
        </div>
        <button class="primary" data-id="next" hidden></button>
      </div>
    </div>`
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`[data-id="${id}"]`)!
  const ground = Chessground(el('board'), { movable: { free: false, events: { after: (from, to) => void answer(from, to) } } })
  const live = createLive()
  let closed = false
  let at = 0
  let helped = false // a wrong try, a hint or the answer
  let turn = 0 // a verdict counts only for the latest thing on the board
  let solved = 0
  const key = (uci: string, from: number) => uci.slice(from, from + 2) as Key

  function place(fen: string, open: boolean, last?: string) {
    const pos = position(fen)
    ground.set({
      fen, turnColor: pos.turn, check: pos.isCheck(),
      lastMove: last ? [key(last, 0), key(last, 2)] : [],
      movable: { color: pos.turn, dests: open ? (chessgroundDests(pos) as Map<Key, Key[]>) : new Map() },
    })
  }

  function verdict(text: string, tone: 'good' | 'bad' | '' = '') {
    el('verdict').textContent = text
    el('verdict').dataset.tone = tone
  }

  function show() {
    const p = round[at]
    const { turn: side } = position(p.fen)
    turn++
    helped = false
    ground.set({ orientation: side })
    ground.setAutoShapes([])
    place(p.fen, true)
    el('count').textContent = `${at + 1} of ${round.length}`
    el('ask').textContent = `${side === 'white' ? 'White' : 'Black'} to move`
    // textContent: names come from downloaded games.
    const san = lineSan(p.fen, [p.uci])[0]
    el('about').textContent = `${p.times > 1 ? `You played ${san} here in ${p.times} games.` : `Against ${p.against.replace(/^Bot (?=[^(])/, '')} you played ${san} here.`} Find something better.`
    verdict('')
    el('next').hidden = true
    for (const id of ['hint', 'answer']) el<HTMLButtonElement>(id).disabled = false
  }

  /** Ends this puzzle and keeps how it went. */
  function finish() {
    const p = round[at]
    if (!helped) solved++
    void trained().catch(() => {})
    keepAnswer(p.id, !helped, today(), p.day).catch((error) => closed || verdict(`${el('verdict').textContent} (Could not save: ${error})`))
    for (const id of ['hint', 'answer']) el<HTMLButtonElement>(id).disabled = true
    el('next').hidden = false
    el('next').textContent = at + 1 < round.length ? 'Next' : 'Finish'
  }

  async function answer(from: Key, to: Key) {
    const p = round[at]
    const pos = position(p.fen)
    const promotes = pos.board.getRole(parseSquare(from)!) === 'pawn' && (to[1] === '1' || to[1] === '8')
    const before = turn
    const piece = promotes ? await askPromotion(pos.turn) : ''
    if (closed || before !== turn) return
    if (piece === undefined) return place(p.fen, true)
    const uci = from + to + piece
    const san = makeSanAndPlay(pos, normalizeMove(pos, parseUci(uci)!))
    const after = makeFen(pos.toSetup())
    const mine = ++turn
    playMove(san)
    ground.setAutoShapes([])
    place(after, false, uci)
    verdict('Checking…')
    try {
      const [was, now] = await Promise.all([live.evaluate(p.fen), live.evaluate(after)])
      if (closed || mine !== turn) return
      if (solves(uci, p.uci, p.best, { ...was, mate: p.mate ?? was.mate }, now)) {
        verdict(`${san} is right. ${praise(p.fen, uci, now)}`.trim(), 'good')
        return finish()
      }
      helped = true
      verdict(uci === p.uci ? 'That is the move you played. Look again.' : `${san} is not it. Try again.`, 'bad')
    } catch {
      if (closed || mine !== turn) return
      verdict('Stockfish could not check that. Try again.')
    }
    setTimeout(() => {
      if (!closed && mine === turn) place(p.fen, true)
    }, 900)
  }

  el('hint').addEventListener('click', () => {
    helped = true
    turn++
    place(round[at].fen, true)
    ground.setAutoShapes([{ orig: key(round[at].best, 0), brush: 'green' }])
    verdict('Move this piece.')
  })
  el('answer').addEventListener('click', async () => {
    const p = round[at]
    helped = true
    const mine = ++turn
    place(p.fen, false)
    ground.setAutoShapes([{ orig: key(p.best, 0), dest: key(p.best, 2), brush: 'green' }])
    const san = lineSan(p.fen, [p.best])[0]
    verdict(`The move was ${san}.`)
    finish()
    const found = await live.evaluate(p.fen).catch(() => undefined)
    if (closed || mine !== turn || found?.best !== p.best || !found.pv) return
    const line = found.pv.slice(1)
    const mate = found.mate !== undefined && found.mate > 0 ? 1 - found.mate : undefined
    verdict(`The move was ${san}. ${praise(p.fen, p.best, { cp: -found.cp, best: line[0] ?? '', pv: line, mate })}`.trim())
  })
  el('next').addEventListener('click', () => {
    if (++at < round.length) return show()
    turn++
    const left = list.length - round.length
    el('count').textContent = ''
    el('ask').textContent = `${solved} of ${round.length} solved without help`
    el('about').textContent = round.length === 1 ? `It comes back ${solved ? 'later, to check it stuck' : 'tomorrow'}.` : `The others come back tomorrow, and solved ones later, to check they stuck.${left ? ` ${left} more ready now.` : ''}`
    verdict('')
    el('next').hidden = true
    root.querySelector<HTMLElement>('.tools')!.hidden = true
  })
  el('leave').addEventListener('click', done)
  show()

  return () => {
    closed = true
    live.close()
    ground.destroy()
  }
}
