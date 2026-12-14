import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import type { GameRecord, MoveClass, ReviewedMove } from '../types'
import { winPercent } from './analyse'
import { createReview } from './review'
import './review.css'

const MARKS: Record<MoveClass, string> = {
  brilliant: '!!', great: '!', best: '★', excellent: '✓', good: '', book: '≡',
  inaccuracy: '?!', mistake: '?', miss: '✗', blunder: '??',
}

/** Draws the review into `root`. Call the returned function before removing it. */
export function mountReview(root: HTMLElement, game: GameRecord) {
  root.innerHTML = `
    <div class="review">
      <div class="board" data-id="board"></div>
      <div class="panel">
        <p data-id="status" role="status">Starting Stockfish…</p>
        <svg data-id="graph" viewBox="0 0 100 100" preserveAspectRatio="none" role="img"
          aria-label="White's winning chances over the game"></svg>
        <p data-id="summary"></p>
        <p data-id="opening"></p>
        <table data-id="counts"></table>
        <ol data-id="moves"></ol>
      </div>
    </div>`
  const el = (id: string) => root.querySelector<HTMLElement>(`[data-id="${id}"]`)!
  const ground = Chessground(el('board'), { viewOnly: true })
  const { review, cancel } = createReview()
  let closed = false

  function show(reviewed: ReviewedMove[], i: number) {
    const best = reviewed[i].bestUci
    // The position before the move, with Stockfish's choice as an arrow.
    ground.set({ fen: game.moves[i].fenBefore })
    ground.setAutoShapes(
      best ? [{ orig: best.slice(0, 2) as Key, dest: best.slice(2, 4) as Key, brush: 'green' }] : [],
    )
    const { cls } = reviewed[i]
    const hint = best && best !== game.moves[i].uci && cls !== 'book' ? `. Best was ${best}` : ''
    el('status').textContent = `${game.moves[i].san}: ${cls}${hint}`
    el('moves').querySelectorAll('button').forEach((b, n) => b.setAttribute('aria-current', String(n === i)))
  }

  function draw(reviewed: ReviewedMove[]) {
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

    const opening = reviewed.map((m) => m.opening).filter(Boolean).pop()
    el('opening').textContent = opening ? `Opening: ${opening}` : ''
    const count = (cls: MoveClass, parity: number) =>
      reviewed.filter((m, i) => m.cls === cls && i % 2 === parity).length
    // Class names and numbers only, so this is safe as HTML.
    el('counts').innerHTML =
      '<tr><th></th><th>White</th><th>Black</th></tr>' +
      (Object.keys(MARKS) as MoveClass[])
        .filter((cls) => reviewed.some((m) => m.cls === cls))
        .map((cls) => `<tr class="${cls}"><th>${MARKS[cls]} ${cls}</th><td>${count(cls, white)}</td><td>${count(cls, 1 - white)}</td></tr>`)
        .join('')

    el('moves').replaceChildren(
      ...reviewed.map((m, i) => {
        const item = document.createElement('li')
        const button = document.createElement('button')
        button.textContent = `${game.moves[i].san} ${MARKS[m.cls]}` // text, never HTML: SAN can come from a file
        button.className = m.cls
        button.addEventListener('click', () => show(reviewed, i))
        item.append(button)
        return item
      }),
    )
    if (reviewed.length) show(reviewed, 0)
    else el('status').textContent = 'No moves to review'
  }

  review(game, (done, total) => {
    if (!closed) el('status').textContent = `Reviewing ${done} of ${total}…`
  }).then(
    (reviewed) => void (closed || draw(reviewed)),
    (error) => void (closed || (el('status').textContent = String(error))),
  )

  return () => {
    closed = true
    cancel()
    ground.destroy()
  }
}
