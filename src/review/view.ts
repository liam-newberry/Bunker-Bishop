import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import type { GameRecord, MoveClass, ReviewedMove } from '../types'
import { winPercent } from './analyse'
import { Chess } from 'chessops/chess'
import { INITIAL_BOARD_FEN, makeFen, parseFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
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
      <div class="board" data-id="board"></div>
      <div class="panel">
        <p data-id="status" role="status">Starting Stockfish…</p>
        <svg data-id="graph" viewBox="0 0 100 100" preserveAspectRatio="none" role="img"
          aria-label="White's winning chances over the game"></svg>
        <p data-id="summary"></p>
        <p data-id="rating"></p>
        <p data-id="opening"></p>
        <table data-id="counts"></table>
        <ol data-id="moves"></ol>
      </div>
    </div>`
  const el = (id: string) => root.querySelector<HTMLElement>(`[data-id="${id}"]`)!
  const ground = Chessground(el('board'), { viewOnly: true })
  const { review, cancel } = createReview()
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

  function show(i: number) {
    const to = Math.max(-1, Math.min(results.length - 1, i))
    if (to !== current && to >= 0) playMove(game.moves[to].san)
    current = to
    const move = game.moves[current]
    const best = results[current]?.bestUci
    ground.set({
      fen: positions[current + 1],
      lastMove: move ? [square(move.uci, 0), square(move.uci, 2)] : [],
    })
    // The arrow is Stockfish's choice for whoever moves next.
    const next = results[current + 1]?.bestUci
    ground.setAutoShapes([
      ...(next ? [{ orig: square(next, 0), dest: square(next, 2), brush: 'green' }] : []),
      // The grade sits on the corner of the square the piece landed on.
      ...(move
        ? [{ orig: square(move.uci, 2), customSvg: { html: `<g transform="translate(60 0) scale(0.4)">${iconShapes(results[current].cls)}</g>` } }]
        : []),
    ])
    if (!move) el('status').textContent = 'Start. Use the arrow keys.'
    else {
      const { cls } = results[current]
      const hint = best && best !== move.uci && cls !== 'book' ? `. Best was ${best}` : ''
      el('status').textContent = `${move.san}: ${cls}${hint}`
    }
    el('moves').querySelectorAll('button').forEach((b, n) => {
      b.setAttribute('aria-current', String(n === current))
      if (n === current) b.scrollIntoView({ block: 'nearest' })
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
    if (!target || !results.length || event.metaKey || event.ctrlKey || event.altKey) return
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
    el('graph').innerHTML = `<line x1="0" y1="50" x2="100" y2="50" /><polyline points="${points}" />`

    const white = game.moves[0]?.fenBefore.split(' ')[1] === 'b' ? 1 : 0
    const average = (parity: number) => {
      const side = reviewed.filter((_, i) => i % 2 === parity)
      return side.length ? `${(side.reduce((s, m) => s + m.accuracy, 0) / side.length).toFixed(1)}%` : '-'
    }
    el('summary').textContent = `Accuracy: White ${average(white)}, Black ${average(1 - white)}`

    const custom = !game.moves[0]?.fenBefore.startsWith(INITIAL_BOARD_FEN)
    const rating = (side: 'white' | 'black') => gameRating(reviewed, side, white === 1, custom) ?? 'too short'
    el('rating').textContent = `Game rating (estimate): White ${rating('white')}, Black ${rating('black')}`

    const opening = reviewed.map((m) => m.opening).filter(Boolean).pop()
    el('opening').textContent = opening ? `Opening: ${opening}` : ''
    const count = (cls: MoveClass, parity: number) =>
      reviewed.filter((m, i) => m.cls === cls && i % 2 === parity).length
    // Our icons, class names and numbers only, so this is safe as HTML.
    el('counts').innerHTML =
      '<tr><th></th><th>White</th><th>Black</th></tr>' +
      ORDER.filter((cls) => reviewed.some((m) => m.cls === cls))
        .map((cls) => `<tr class="${cls}"><th>${icon(cls)} ${cls}</th><td>${count(cls, white)}</td><td>${count(cls, 1 - white)}</td></tr>`)
        .join('')

    el('moves').replaceChildren(
      ...reviewed.map((m, i) => {
        const item = document.createElement('li')
        const button = document.createElement('button')
        button.innerHTML = icon(m.cls)
        button.append(` ${game.moves[i].san}`) // as text: SAN can come from a file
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
    ground.destroy()
  }
}
