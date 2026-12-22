// The analysis board: move both sides freely while Stockfish keeps score.
import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import { chessgroundDests } from 'chessops/compat'
import { parseSquare } from 'chessops/util'
import { copyText } from '../clipboard'
import { takenHtml } from '../game/material'
import '../game/game.css'
import { playMove } from '../sound'
import { winPercent } from '../review/analyse'
import { lineSan } from '../review/explain'
import { createLive } from '../review/live'
import '../review/review.css'
import { createTree, position, readFen } from './tree'
import './explore.css'

/** Kept while the app is open, so a look at another screen loses nothing. */
const tree = createTree()

/** `importPgn` asks for a file and reviews it. Call the returned function before removing it. */
export function mountExplore(root: HTMLElement, importPgn: () => void) {
  root.innerHTML = `
    <div class="review explore">
      <div class="evalbar" data-id="evalbar" aria-hidden="true"><div data-id="fill"></div><span data-id="score"></span></div>
      <div class="column" data-id="column">
        <div class="player"><span class="avatar">B</span><span class="id"><span class="name">Black</span><span class="material" data-id="black-material"></span></span></div>
        <div class="board" data-id="board"></div>
        <div class="player"><span class="avatar">W</span><span class="id"><span class="name">White</span><span class="material" data-id="white-material"></span></span></div>
      </div>
      <div class="panel report">
        <button class="import" data-id="import">Import PGN…</button>
        <p class="status" data-id="status" role="status"></p>
        <p class="opening" data-id="name"></p>
        <p data-id="line"></p>
        <ol class="moves" data-id="moves"></ol>
        <div class="arrows">
          <button data-id="back" aria-label="Previous move">‹</button>
          <button data-id="forward" aria-label="Next move">›</button>
        </div>
        <label class="check"><input type="checkbox" data-id="arrow" checked /> Show the best move</label>
        <div class="tools">
          <button data-id="flip">Flip board</button>
          <button data-id="reset">Start position</button>
        </div>
        <form data-id="paste">
          <label>Position (FEN)<input data-id="fen" spellcheck="false" autocomplete="off" /></label>
          <div class="tools"><button>Set up</button><button type="button" data-id="copy">Copy</button></div>
          <p class="problem" data-id="problem" role="alert"></p>
        </form>
      </div>
    </div>`
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`[data-id="${id}"]`)!
  const ground = Chessground(el('board'), { movable: { free: false, events: { after: (from, to) => void moved(from, to) } } })
  const live = createLive()
  let closed = false

  function moved(from: Key, to: Key) {
    const pos = position(tree.now.fen)
    // A queen: anything else is rare enough to set up by FEN.
    const promotes = pos.board.getRole(parseSquare(from)!) === 'pawn' && (to[1] === '1' || to[1] === '8')
    if (tree.play(from + to + (promotes ? 'q' : ''))) playMove(tree.now.san!)
    draw()
  }

  function draw() {
    const { fen, uci } = tree.now
    const pos = position(fen)
    ground.set({
      fen,
      turnColor: pos.turn,
      check: pos.isCheck(),
      lastMove: uci ? [uci.slice(0, 2) as Key, uci.slice(2, 4) as Key] : [],
      movable: { color: pos.turn, dests: chessgroundDests(pos) as Map<Key, Key[]> },
    })
    ground.setAutoShapes([])
    for (const color of ['white', 'black'] as const) el(`${color}-material`).innerHTML = takenHtml(pos.board, color)
    el('name').textContent = tree.opening
    el('line').textContent = ''
    el<HTMLInputElement>('fen').value = fen
    el('problem').textContent = ''
    el<HTMLButtonElement>('back').disabled = tree.at === 0
    el<HTMLButtonElement>('forward').disabled = tree.at === tree.steps.length - 1
    const turn = pos.turn === 'white' ? 'White' : 'Black'
    el('status').textContent = pos.isCheckmate() ? `Checkmate. ${turn === 'White' ? 'Black' : 'White'} wins.`
      : pos.isStalemate() ? 'Stalemate. A draw.'
      : pos.isInsufficientMaterial() ? 'Not enough pieces to win. A draw.'
      : `${turn} to move`

    const [, first, , , , number] = tree.steps[0].fen.split(' ')
    const shift = first === 'b' ? 1 : 0
    const nodes: Node[] = []
    const add = (tag: string, text: string) => {
      const made = document.createElement(tag)
      made.textContent = text
      nodes.push(made)
      return made
    }
    tree.steps.slice(1).forEach((step, i) => {
      const half = i + shift
      if (half % 2 === 0 || i === 0) add('li', `${(Number(number) || 1) + Math.floor(half / 2)}.`)
      if (i === 0 && shift) add('span', '…')
      const button = add('button', step.san!)
      if (i + 1 === tree.at) button.className = 'shown'
      button.addEventListener('click', () => go(i + 1))
    })
    el('moves').replaceChildren(...nodes)
    el('moves').querySelector('.shown')?.scrollIntoView({ block: 'nearest' })
    void look(fen)
  }

  /** Asks Stockfish, and shows the answer if the board hasn't moved on. */
  async function look(fen: string) {
    try {
      const found = await live.evaluate(fen)
      if (closed || fen !== tree.now.fen) return
      const cp = fen.split(' ')[1] === 'b' ? -found.cp : found.cp
      el('fill').style.height = `${winPercent(cp)}%`
      el('score').textContent = Math.abs(cp) >= 10_000 ? '#' : `${cp > 0 ? '+' : ''}${(cp / 100).toFixed(1)}`
      const show = el<HTMLInputElement>('arrow').checked
      const line = lineSan(fen, found.pv ?? [])
      el('line').textContent = show && line.length ? `Best line: ${line.join(' ')}` : ''
      ground.setAutoShapes(show && found.best ? [{ orig: found.best.slice(0, 2) as Key, dest: found.best.slice(2, 4) as Key, brush: 'green' }] : [])
    } catch (error) {
      if (!closed) el('line').textContent = String(error)
    }
  }

  function go(to: number) {
    const before = tree.at
    tree.go(to)
    if (tree.at === before) return
    if (tree.at > before) playMove(tree.now.san!)
    draw()
  }

  function onKey(event: KeyboardEvent) {
    if (document.querySelector('dialog[open]') || event.target instanceof HTMLInputElement || event.metaKey || event.ctrlKey || event.altKey) return
    const to = { ArrowLeft: tree.at - 1, ArrowRight: tree.at + 1, ArrowUp: 0, ArrowDown: Infinity }[event.key]
    if (to === undefined) return
    event.preventDefault()
    go(to)
  }
  document.addEventListener('keydown', onKey)
  el('import').addEventListener('click', importPgn)
  el('back').addEventListener('click', () => go(tree.at - 1))
  el('forward').addEventListener('click', () => go(tree.at + 1))
  el('arrow').addEventListener('change', () => void look(tree.now.fen))
  el('flip').addEventListener('click', () => {
    const flipped = el('column').classList.toggle('flipped')
    el('evalbar').classList.toggle('flipped', flipped)
    ground.set({ orientation: flipped ? 'black' : 'white' })
  })
  el('reset').addEventListener('click', () => (tree.reset(), draw()))
  el('paste').addEventListener('submit', (event) => {
    event.preventDefault()
    try {
      tree.reset(readFen(el<HTMLInputElement>('fen').value))
      draw()
    } catch (error) {
      el('problem').textContent = (error as Error).message
    }
  })
  el('copy').addEventListener('click', () =>
    copyText(tree.now.fen).then(
      () => (el('status').textContent = 'Position copied.'),
      (error) => (el('status').textContent = String(error)),
    ),
  )
  draw()

  return () => {
    closed = true
    document.removeEventListener('keydown', onKey)
    live.close()
    ground.destroy()
  }
}
