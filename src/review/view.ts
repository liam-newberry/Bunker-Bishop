import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import type { GameRecord, MoveClass, ReviewedMove } from '../types'
import { winPercent } from './analyse'
import { Chess, normalizeMove } from 'chessops/chess'
import { chessgroundDests } from 'chessops/compat'
import { INITIAL_BOARD_FEN, makeFen, parseFen } from 'chessops/fen'
import { makeSanAndPlay } from 'chessops/san'
import { parseSquare, parseUci } from 'chessops/util'
import { copyText } from '../clipboard'
import { toPgn } from '../pgn/pgn'
import { explain, lineSan } from './explain'
import { createLive } from './live'
import { takenHtml } from '../game/material'
import { playMove } from '../sound'
import { icon, iconShapes } from './icons'
import { gameRating } from './rating'
import { createReview } from './review'
import './review.css'

const ORDER: MoveClass[] = [
  'brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder',
]

/** Draws the review into `root`. Call the returned function before removing it. */
export function mountReview(
  root: HTMLElement,
  game: GameRecord,
  onDone?: (reviewed: ReviewedMove[]) => void,
) {
  root.innerHTML = `
    <div class="review">
      <div class="evalbar" data-id="evalbar" aria-hidden="true"><div data-id="fill"></div><span data-id="score"></span></div>
      <div class="column" data-id="column">
        <div class="player"><span class="avatar">B</span><span class="id"><span class="name" data-id="black-top"></span><span class="material" data-id="black-material"></span></span></div>
        <div class="board" data-id="board"></div>
        <div class="player"><span class="avatar">W</span><span class="id"><span class="name" data-id="white-bottom"></span><span class="material" data-id="white-material"></span></span></div>
        <div class="strip">
          <button data-id="prev" aria-label="Previous move">‹</button>
          <ol data-id="moves"></ol>
          <button data-id="next" aria-label="Next move">›</button>
        </div>
      </div>
      <div class="panel report">
        <p class="status" data-id="status" role="status">Starting Stockfish…</p>
        <svg class="graph" data-id="graph" viewBox="0 0 100 100" preserveAspectRatio="none" role="img"
          aria-label="White's winning chances over the game"></svg>
        <p data-id="why"></p>
        <p data-id="line"></p>
        <p data-id="opening"></p>
        <table data-id="counts"></table>
        <button class="primary" data-id="start" disabled>Start review</button>
        <div class="tools">
          <button data-id="retry" disabled>Retry mistakes</button>
          <button data-id="answer" hidden>Show answer</button>
          <button data-id="skip" hidden>Next mistake</button>
          <button data-id="flip">Flip board</button>
          <button data-id="copy-moves">Copy moves</button>
          <button data-id="copy-position">Copy position</button>
        </div>
      </div>
    </div>`
  const el = (id: string) => root.querySelector<HTMLElement>(`[data-id="${id}"]`)!
  const ground = Chessground(el('board'), {
    movable: { free: false, events: { after: (from, to) => void tryMove(from, to) } },
  })
  // textContent: these names come from files.
  el('white-bottom').textContent = game.white
  el('black-top').textContent = game.black
  const { review, cancel } = createReview()
  const live = createLive()
  let fen = '' // on the board now, whether from the game or tried by hand
  let trying = false
  let retry: { list: number[]; at: number } | undefined
  let closed = false

  // The position after each move; `positions[0]` is the start.
  const positions = game.moves.map((m) => m.fenBefore)
  const lastMove = game.moves[game.moves.length - 1]
  if (lastMove) {
    const pos = Chess.fromSetup(parseFen(lastMove.fenBefore).unwrap()).unwrap()
    pos.play(parseUci(lastMove.uci)!)
    positions.push(makeFen(pos.toSetup()))
  }
  const square = (uci: string, at: number) => uci.slice(at, at + 2) as Key
  let results: ReviewedMove[] = []
  let current = -1 // the move on the board; -1 is the starting position

  function taken(fen: string) {
    const { board } = parseFen(fen).unwrap()
    for (const color of ['white', 'black'] as const) el(`${color}-material`).innerHTML = takenHtml(board, color)
  }
  /** Puts a position on the board, ready for either side to be moved by hand. */
  function place(next: string, last?: string) {
    fen = next
    const pos = Chess.fromSetup(parseFen(next).unwrap()).unwrap()
    ground.set({
      fen: next,
      turnColor: pos.turn,
      check: pos.isCheck(),
      lastMove: last ? [square(last, 0), square(last, 2)] : [],
      movable: { color: pos.turn, dests: chessgroundDests(pos) as Map<Key, Key[]> },
    })
    taken(next)
  }

  /** `cp` is from White's side. */
  function setBar(cp: number) {
    setBar(cp)
    const at = String(current < 0 ? 0 : (current / Math.max(1, results.length - 1)) * 100)
    el('graph').querySelector('.cursor')?.setAttribute('x1', at)
    el('graph').querySelector('.cursor')?.setAttribute('x2', at)
    if (!move) el('status').textContent = 'Start. Use the arrow keys.'
    else {
      const { cls } = results[current]
      const hint = best && best !== move.uci && cls !== 'book' ? `. Best was ${lineSan(positions[current], [best])[0] ?? best}` : ''
      el('status').textContent = `${move.san}: ${cls}${hint}`
    }
    el('moves').querySelectorAll('button').forEach((b, n) => {
      b.setAttribute('aria-current', String(n === current))
      if (n === current) b.scrollIntoView({ block: 'nearest', inline: 'center' })
    })
  }

  const KEYS: Record<string, () => number> = {
    ArrowLeft: () => current - 1,
    ArrowRight: () => current + 1,
    ArrowUp: () => -1,
    ArrowDown: () => results.length - 1,
  }
  function onKey(event: KeyboardEvent) {
    const target = KEYS[event.key]
    if (!target || !results.length || event.target instanceof HTMLInputElement || event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault() // don't scroll the page
    show(target())
  }
  document.addEventListener('keydown', onKey)

  function draw(reviewed: ReviewedMove[]) {
    results = reviewed
    const x = (i: number) => (i / Math.max(1, reviewed.length - 1)) * 100
    const dots = reviewed.map((m, i) => `${x(i)},${100 - winPercent(m.cpWhite)}`)
    // One move is drawn as a flat line, so it can be seen.
    const points = (dots.length === 1 ? [dots[0], `100,${dots[0].split(',')[1]}`] : dots).join(' ')
    // A grade dot is a zero-length line: it stays round when the graph stretches.
    const marks = reviewed
      .map((m, i) =>
        ['brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(m.cls)
          ? `<path class="dot ${m.cls}" d="M${x(i)} ${100 - winPercent(m.cpWhite)}h0"/>`
          : '',
      )
      .join('')
    el('graph').innerHTML =
      `<polygon points="0,100 ${points} 100,100"/><line class="middle" x1="0" y1="50" x2="100" y2="50"/>` +
      `<line class="cursor" x1="0" y1="0" x2="0" y2="100"/>${marks}`

    const white = game.moves[0]?.fenBefore.split(' ')[1] === 'b' ? 1 : 0
    const average = (parity: number) => {
      const side = reviewed.filter((_, i) => i % 2 === parity)
      return side.length ? (side.reduce((s, m) => s + m.accuracy, 0) / side.length).toFixed(1) : '-'
    }
    const custom = !game.moves[0]?.fenBefore.startsWith(INITIAL_BOARD_FEN)
    const rating = (side: 'white' | 'black') => gameRating(reviewed, side, white === 1, custom) ?? '-'

    const opening = reviewed.map((m) => m.opening).filter(Boolean).pop()
    el('opening').textContent = opening ?? ''
    const count = (cls: MoveClass, parity: number) =>
      reviewed.filter((m, i) => m.cls === cls && i % 2 === parity).length
    const boxes = (label: string, w: unknown, b: unknown) =>
      `<tr class="boxes"><td><b>${w}</b></td><th>${label}</th><td><b>${b}</b></td></tr>`
    // Our icons, class names and numbers only, so this is safe as HTML.
    el('counts').innerHTML =
      '<tr class="sides"><td>White</td><th></th><td>Black</td></tr>' +
      boxes('Accuracy', average(white), average(1 - white)) +
      ORDER.map((cls) => {
        const cell = (parity: number) => {
          const n = count(cls, parity)
          return `<td class="${n ? cls : 'none'}">${n}</td>`
        }
        return `<tr>${cell(white)}<th>${icon(cls)} ${cls}</th>${cell(1 - white)}</tr>`
      }).join('') +
      boxes('Game rating (estimate)', rating('white'), rating('black'))
    ;(el('start') as HTMLButtonElement).disabled = !reviewed.length
    ;(el('retry') as HTMLButtonElement).disabled = !mistakes().length

    el('moves').replaceChildren(
      ...reviewed.map((m, i) => {
        const item = document.createElement('li')
        const button = document.createElement('button')
        button.append(`${game.moves[i].san} `) // as text: SAN can come from a file
        button.insertAdjacentHTML('beforeend', icon(m.cls))
        button.setAttribute('aria-label', `${game.moves[i].san}, ${m.cls}`)
        button.className = m.cls
        button.addEventListener('click', () => show(i))
        item.append(button)
        return item
      }),
    )
    if (reviewed.length) show(-1)
    else el('status').textContent = 'No moves to review'
  }

  el('prev').addEventListener('click', () => results.length && show(current - 1))
  el('next').addEventListener('click', () => results.length && show(current + 1))
  el('start').addEventListener('click', () => show(0))
  el('graph').addEventListener('click', (event) => {
    if (!results.length) return
    const { left, width } = el('graph').getBoundingClientRect()
    show(Math.round(((event.clientX - left) / width) * (results.length - 1)))
  })

  el('flip').addEventListener('click', () => flip())
  el('retry').addEventListener('click', () => {
    if (retry) return show(current)
    const list = mistakes()
    if (!list.length) return
    trying = false
    setRetry({ list, at: 0 })
    ask()
  })
  el('skip').addEventListener('click', () => {
    if (!retry) return
    retry.at = (retry.at + 1) % retry.list.length
    ask()
  })
  el('answer').addEventListener('click', () => {
    if (!retry) return
    const i = retry.list[retry.at]
    const best = results[i].bestUci
    place(positions[i], game.moves[i - 1]?.uci)
    ground.setAutoShapes([{ orig: square(best, 0), dest: square(best, 2), brush: 'green' }])
    el('status').textContent = `The best move was ${lineSan(positions[i], [best])[0] ?? best}.`
  })
  const copy = (what: string, text: () => string) =>
    copyText(text()).then(
      () => (el('status').textContent = `${what} copied.`),
      (error) => (el('status').textContent = String(error)),
    )
  el('copy-moves').addEventListener('click', () => copy('Moves', () => toPgn(game)))
  el('copy-position').addEventListener('click', () => copy('Position', () => fen))

  review(game, (done, total) => {
    if (!closed) el('status').textContent = `Reviewing ${done} of ${total}…`
  }).then(
    (reviewed) => {
      if (closed) return
      draw(reviewed)
      onDone?.(reviewed)
    },
    (error) => void (closed || (el('status').textContent = String(error))),
  )

  return () => {
    closed = true
    document.removeEventListener('keydown', onKey)
    cancel()
    live.close()
    ground.destroy()
  }
}
