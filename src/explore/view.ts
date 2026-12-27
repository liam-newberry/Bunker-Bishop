// The analysis board: move both sides freely while Stockfish keeps score.
import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import { chessgroundDests } from 'chessops/compat'
import { INITIAL_FEN } from 'chessops/fen'
import { parseSquare } from 'chessops/util'
import { shortDate } from '../dates'
import { copyText } from '../clipboard'
import { onClosing } from '../closing'
import { takenHtml } from '../game/material'
import '../game/game.css'
import { keep, ownFile, trimmed } from '../openings/own'
import { askPromotion } from '../promote'
import { playMove } from '../sound'
import { barText } from '../review/score'
import { winPercent } from '../review/analyse'
import { lineSan } from '../review/explain'
import { createLive } from '../review/live'
import '../review/review.css'
import { boardsFile, freeName, put, type Boards } from './boards'
import { games, share, type Mine, type Side } from './mine'
import { createTree, onward, position, readFen, type Step } from './tree'
import { getPref, setPref } from '../prefs'
import './explore.css'

/** Kept while the app is open, so a look at another screen loses nothing. */
const tree = createTree()
/** What was on the board before it was cleared or replaced, until you play on. */
let undone: { board: Boards['last']; editing?: string } | undefined
/** The saved boards, once they have been read. */
let kept: Boards | undefined
let lastOnDisk = '' // the board as last written, for sure
let saving = false // one change to the list at a time
const written = () => new Date().toLocaleDateString('sv').replaceAll('-', '.')

/** `importPgn` asks for a file and reviews it. `drill` opens a line just saved, to practice it. Call the returned function before removing it. */
export function mountExplore(root: HTMLElement, importPgn: () => void, mine: Mine, drill: (line: string) => void) {
  root.innerHTML = `
    <div class="review explore">
      <div class="evalbar" data-id="evalbar" aria-hidden="true"><div data-id="fill"></div><span data-id="score"></span></div>
      <div class="column" data-id="column">
        <div class="player"><span class="avatar">B</span><span class="id"><span class="name">Black</span><span class="material" data-id="black-material"></span></span></div>
        <div class="board" data-id="board"></div>
        <div class="player"><span class="avatar">W</span><span class="id"><span class="name">White</span><span class="material" data-id="white-material"></span></span></div>
      </div>
      <div class="panel report">
        <p class="status" data-id="status" role="status"></p>
        <p class="opening" data-id="name"></p>
        <p data-id="line"></p>
        <ol class="moves" data-id="moves"></ol>
        <div class="arrows">
          <button data-id="back" aria-label="Previous move">‹</button>
          <button data-id="forward" aria-label="Next move">›</button>
        </div>
        <label class="check"><input type="checkbox" data-id="arrow" checked /> Show the best move</label>
        <section class="mine" data-id="mine">
          <div class="mine-head"><b>Your games</b><fieldset class="chips seg" aria-label="You play">${(['white', 'black'] as const).map((s) => `<label><input type="radio" name="side" value="${s}" /><span>${s === 'white' ? 'White' : 'Black'}</span></label>`).join('')}</fieldset></div>
          <p class="quiet" data-id="mine-note"></p>
          <ul data-id="mine-moves"></ul>
        </section>
        <p class="problem" data-id="problem" role="alert"></p>
        <div class="tools">
          <button data-id="boards" disabled>Save or open…</button>
          <button data-id="import">Import PGN…</button>
        </div>
        <button data-id="toggle"></button>
        <div class="details" data-id="details">
          <div class="tools">
            <button data-id="flip">Flip board</button>
            <button data-id="first">Go to the start</button>
            <button data-id="reset"></button>
            <button class="risky" data-id="cut" title="Takes out the move on the board and all that follow it"></button>
            <button data-id="as-line">Save as opening line…</button>
          </div>
          <form data-id="paste">
            <label>Position (FEN)<input data-id="fen" spellcheck="false" autocomplete="off" /></label>
            <div class="tools"><button>Set up</button><button type="button" data-id="copy">Copy</button></div>
          </form>
        </div>
      </div>
    </div>
    <dialog class="boards" data-id="shelf">
      <h2>Saved boards</h2>
      <form data-id="save"><label>Name for this board<input data-id="title" maxlength="60" autocomplete="off" required /></label><button class="primary" data-id="keep">Save</button></form>
      <p class="problem" data-id="trouble" role="alert"></p>
      <ul data-id="list"></ul>
      <form method="dialog"><button>Close</button></form>
    </dialog>
    <dialog class="boards own-line" data-id="line-dialog">
      <h2 data-id="line-title">Save as opening line</h2>
      <p data-id="line-moves"></p>
      <form data-id="line-form">
        <label>Name<input data-id="line-name" maxlength="60" autocomplete="off" required /></label>
        <label>Why you play it, if you like<input data-id="line-note" maxlength="200" autocomplete="off" /></label>
        <fieldset class="chips seg" aria-label="You play">${(['white', 'black'] as const).map((s) => `<label><input type="radio" name="line-side" value="${s}" /><span>As ${s === 'white' ? 'White' : 'Black'}</span></label>`).join('')}</fieldset>
        <p class="problem" data-id="line-trouble" role="alert"></p>
        <div class="tools"><button class="primary" data-id="line-keep">Save</button><button type="button" data-id="line-close">Cancel</button></div>
      </form>
    </dialog>`
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`[data-id="${id}"]`)!
  const ground = Chessground(el('board'), { movable: { free: false, events: { after: (from, to) => void moved(from, to) } } })
  const live = createLive()
  let closed = false

  async function moved(from: Key, to: Key) {
    const { fen } = tree.now
    const pos = position(fen)
    const promotes = pos.board.getRole(parseSquare(from)!) === 'pawn' && (to[1] === '1' || to[1] === '8')
    const piece = promotes ? await askPromotion(pos.turn) : ''
    if (closed || tree.now.fen !== fen) return
    if (piece !== undefined && tree.play(from + to + piece)) (undone = undefined), playMove(tree.now.san!)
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

    el('reset').textContent = undone ? 'Undo' : 'Clear the board'
    el('reset').title = undone ? 'Puts back what was here before' : ''
    el<HTMLButtonElement>('reset').disabled = !undone && tree.steps.length === 1 && tree.now.fen === INITIAL_FEN
    el<HTMLButtonElement>('first').disabled = tree.at === 0
    const [, first, , , , number] = tree.steps[0].fen.split(' ')
    const shift = first === 'b' ? 1 : 0
    const make = (tag: string, text = '') => Object.assign(document.createElement(tag), { textContent: text })
    const count = (path: Step[]) => `${(Number(number) || 1) + Math.floor((path.length - 2 + shift) / 2)}.`
    const blacks = (path: Step[]) => (path.length + shift) % 2 === 1
    const move = (path: Step[]) => {
      const button = make('button', path.at(-1)!.san)
      if (path.at(-1) === tree.now) button.className = 'shown'
      button.addEventListener('click', () => {
        const before = tree.now
        tree.show(path)
        if (tree.now !== before) playMove(tree.now.san!)
        draw()
      })
      return button
    }
    /** A line from the last of `path`. After each move come the others tried in its place, except for the first. */
    const written = (path: Step[]): HTMLElement[] => {
      const nodes: HTMLElement[] = []
      let numbered = false
      onward(path.at(-1)!).forEach((step, i) => {
        const before = i ? path : path.slice(0, -1)
        path = [...before, step]
        const both = make('span', numbered && blacks(path) ? '' : count(path) + (blacks(path) ? '..' : '')) // stay together on a row
        both.append(move(path))
        nodes.push(both)
        const others = i ? before.at(-1)!.next.slice(1) : []
        for (const other of others) {
          const inside = written([...before, other])
          inside[0].prepend('(')
          inside.at(-1)!.append(')')
          nodes.push(...inside)
        }
        numbered = !others.length
      })
      return nodes
    }
    const nodes: Node[] = []
    let path = [tree.steps[0]]
    let open = false // a row that waits for Black's move
    for (const step of onward(path[0]).slice(1)) {
      const before = path
      path = [...before, step]
      if (!open) nodes.push(make('li', count(path)), ...(blacks(path) ? [make('span', '…')] : []))
      nodes.push(move(path))
      open = !blacks(path)
      const others = before.at(-1)!.next.slice(1)
      if (!others.length) continue
      if (open) nodes.push(make('span', '…'))
      open = false
      for (const other of others) {
        const line = make('div')
        line.className = 'side-line'
        line.append(...written([...before, other]))
        nodes.push(line)
      }
    }
    el('moves').replaceChildren(...nodes)
    el('cut').textContent = 'Delete from here on'
    el<HTMLButtonElement>('cut').disabled = tree.at === 0
    el('moves').querySelector('.shown')?.scrollIntoView({ block: 'nearest' })
    drawMine()
    keepLast()
    void look(fen)
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  /** Remembers the board as it is, once you stop for a moment. */
  function keepLast() {
    clearTimeout(timer)
    timer = setTimeout(() => void writeLast(), 600)
  }
  async function writeLast() {
    clearTimeout(timer)
    const last = tree.board
    const text = JSON.stringify(last)
    if (!kept || saving || text === lastOnDisk) return // looked at again after saving
    try {
      await boardsFile.write({ ...kept, last })
      lastOnDisk = text
    } catch (error) {
      // Tried again at the next move, on leaving, and on closing the app.
      if (!closed) el('problem').textContent = `Could not keep this board: ${error instanceof Error ? error.message : error}`
    }
  }

  const shelf = el<HTMLDialogElement>('shelf')
  const title = el<HTMLInputElement>('title')
  let editing: string | undefined // the saved board being worked on
  const named = () => (el('keep').textContent = kept?.boards.some((b) => b.name === title.value.trim()) ? 'Replace' : 'Save')
  async function store(boards: Boards['boards']) {
    if (saving) {
      el('trouble').textContent = 'Still saving the last change. Try again in a moment.'
      return false
    }
    saving = true
    const next = { last: tree.board, boards }
    el('trouble').textContent = ''
    try {
      await boardsFile.write(next)
      kept = next // only now: what is shown is what is on disk
      lastOnDisk = JSON.stringify(next.last)
      return true
    } catch (error) {
      el('trouble').textContent = `Could not save: ${error instanceof Error ? error.message : error}`
      return false
    } finally {
      saving = false
      if (!closed) {
        drawShelf()
        keepLast()
      } else void writeLast()
    }
  }
  function drawShelf() {
    named()
    const boards = kept?.boards ?? []
    el('list').replaceChildren(
      ...boards.map((board) => {
        const item = document.createElement('li')
        const [open, bin] = [document.createElement('button'), document.createElement('button')]
        const [name, about] = [document.createElement('b'), document.createElement('small')]
        name.textContent = board.name // as text: you typed it
        about.textContent = `${board.moves.length} ${board.moves.length === 1 ? 'move' : 'moves'} · ${board.lines ? `${board.lines.length} lines · ` : ''}${shortDate(board.date)}`
        open.append(name, about)
        open.addEventListener('click', () => {
          let whole
          try {
            keepUndo(() => (whole = tree.open(board)))
          } catch (error) {
            return void (el('trouble').textContent = (error as Error).message)
          }
          // Saved again under its own name, a shortened board would replace the rest of it.
          editing = whole ? board.name : undefined
          shelf.close()
          draw()
          if (!whole) el('problem').textContent = 'Only the first moves of this board could be read. The saved one is unchanged.'
        })
        bin.textContent = 'Delete'
        bin.className = 'risky'
        bin.addEventListener('click', () => {
          if (bin.textContent === 'Delete') return void (bin.textContent = 'Sure?')
          if (editing === board.name) editing = undefined
          void store(kept!.boards.filter((b) => b !== board))
        })
        item.append(open, bin)
        return item
      }),
    )
    if (!boards.length) el('list').textContent = 'Nothing saved yet.'
  }
  title.addEventListener('input', named)
  el('boards').addEventListener('click', () => {
    title.value = editing ?? freeName(kept!.boards, tree.opening || 'My analysis')
    el('trouble').textContent = ''
    drawShelf()
    shelf.showModal()
    title.select()
  })
  el('save').addEventListener('submit', (event) => {
    event.preventDefault()
    const name = title.value.trim()
    if (!name || !kept) return
    void store(put(kept.boards, { name, date: written(), ...tree.board })).then((saved) => {
      if (saved) editing = name
    })
  })
  // The moves up to the one on screen, as a line to drill under Openings.
  const lineBox = el<HTMLDialogElement>('line-dialog')
  const lineSide = () => root.querySelector<HTMLInputElement>('[name=line-side]:checked')!.value as Side
  const lineMoves = () => (tree.steps[0].fen === INITIAL_FEN ? trimmed(tree.steps.slice(1, tree.at + 1).map((s) => s.san!), lineSide()) : [])
  function drawLine() {
    const sans = lineMoves()
    el<HTMLButtonElement>('line-keep').disabled = !sans.length
    el('line-moves').textContent = sans.length
      ? sans.map((san, i) => (i % 2 ? san : `${i / 2 + 1}. ${san}`)).join(' ')
      : tree.steps[0].fen !== INITIAL_FEN ? 'A line has to begin at the start position.' : 'Play some moves on the board first, up to one of yours.'
  }
  el('as-line').addEventListener('click', () => {
    root.querySelector<HTMLInputElement>(`[name=line-side][value=${side}]`)!.checked = true
    el<HTMLInputElement>('line-name').value = (tree.opening || 'My line').slice(0, 60)
    el<HTMLInputElement>('line-note').value = el('line-trouble').textContent = ''
    lineDone(false)
    drawLine()
    lineBox.showModal()
  })
  for (const box of root.querySelectorAll('[name=line-side]')) box.addEventListener('change', drawLine)
  let savedLine = ''
  /** Once it is saved, the box offers to practice it. */
  function lineDone(done: boolean) {
    for (const part of root.querySelectorAll<HTMLElement>('[data-id=line-form] > :is(label, fieldset)')) part.hidden = done
    el('line-title').textContent = done ? 'Saved' : 'Save as opening line'
    el('line-keep').textContent = done ? 'Practice now' : 'Save'
    el('line-close').textContent = done ? 'Later' : 'Cancel'
    if (!done) savedLine = ''
  }
  el('line-close').addEventListener('click', () => lineBox.close())
  el('line-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    if (savedLine) {
      lineBox.close()
      return drill(savedLine)
    }
    const name = el<HTMLInputElement>('line-name').value.trim()
    const sans = lineMoves()
    const button = el<HTMLButtonElement>('line-keep')
    if (!name || !sans.length || button.disabled) return
    button.disabled = true
    try {
      const line = { name, note: el<HTMLInputElement>('line-note').value.trim(), side: lineSide(), moves: sans.join(' ') }
      const lines = keep((await ownFile.read()) ?? [], line, String(Date.now()))
      await ownFile.write(lines)
      if (closed) return
      savedLine = lines[0].id
      lineDone(true)
    } catch (error) {
      if (!closed) el('line-trouble').textContent = `Could not save: ${error instanceof Error ? error.message : error}`
    }
    button.disabled = false
  })
  const ready = () => (el<HTMLButtonElement>('boards').disabled = false)
  if (kept) ready()
  else
    boardsFile.read().then(
      (found) => {
        if (closed) return // the next visit reads it again, and puts the board back
        kept = found ?? { boards: [] }
        lastOnDisk = JSON.stringify(found?.last) ?? ''
        ready()
        // Back to where you left off, unless you have begun something already.
        if (found?.last && tree.steps.length === 1 && tree.now.fen === createTree().now.fen) {
          let whole = false
          try {
            whole = tree.open(found.last)
          } catch {
            tree.reset()
          }
          // Kept under a name as it was, because the board on screen is about to take its place.
          if (!whole) kept = { ...kept, boards: put(kept.boards, { ...found.last, name: freeName(kept.boards, 'Unreadable board'), date: written() }) }
          draw()
          if (!whole) el('problem').textContent = 'Your last board could not be read in full. It is kept under Save or open.'
        }
      },
      (error) => closed || (el('problem').textContent = `Could not open your boards: ${error instanceof Error ? error.message : error}`),
    )

  let side: Side = getPref('explorer-side') === 'black' ? 'black' : 'white'
  let reading = '' // how far the counting is, or what went wrong
  /** What you play here, or what is played against you. */
  function drawMine() {
    const { fen } = tree.now
    const yours = (fen.split(' ')[1] === 'b') === (side === 'black')
    const found = mine.at(side, fen)
    const total = found.reduce((sum, t) => sum + games(t), 0)
    el('mine-note').textContent = reading || (
      !mine.size ? 'Play a few games, or add your username in My games, Online games, to see what you usually play.'
      : !found.length ? 'None of your games got here.'
      : `${yours ? 'You played' : 'They played'}, in ${total} ${total === 1 ? 'game' : 'games'}: won, drew, lost.`)
    el('mine-moves').replaceChildren(
      ...found.map((t) => {
        const item = document.createElement('li')
        const button = document.createElement('button')
        const n = games(t)
        // SAN is written by our own reader from legal moves; the rest are numbers.
        button.innerHTML = `<b>${t.san}</b><span>${n}</span><i style="--won:${(100 * t.won) / n}%;--drawn:${(100 * (t.won + t.drawn)) / n}%"></i><span>${share(t)}%</span>`
        button.setAttribute('aria-label', `${t.san}: ${t.won} won, ${t.drawn} drawn, ${t.lost} lost`)
        button.title = `${t.won} won, ${t.drawn} drawn, ${t.lost} lost`
        button.addEventListener('click', () => {
          if (tree.play(t.uci)) (undone = undefined), playMove(tree.now.san!)
          draw()
        })
        item.append(button)
        return item
      }),
    )
  }
  for (const box of root.querySelectorAll<HTMLInputElement>('[name=side]')) {
    box.checked = box.value === side
    box.addEventListener('change', () => {
      side = box.value as Side
      setPref('explorer-side', side)
      flip(side === 'black')
      drawMine()
    })
  }
  reading = 'Reading your games…'
  mine.load((done, total) => {
    if (closed) return
    reading = `Reading your games: ${done} of ${total}…`
    el('mine-note').textContent = reading
  }).then(
    () => (reading = ''),
    (error) => (reading = `Could not read your games: ${error instanceof Error ? error.message : error}`),
  ).then(() => closed || drawMine())

  /** Asks Stockfish, and shows the answer if the board hasn't moved on. */
  async function look(fen: string) {
    try {
      const found = await live.evaluate(fen)
      if (closed || fen !== tree.now.fen) return
      const cp = fen.split(' ')[1] === 'b' ? -found.cp : found.cp
      el('fill').style.height = `${winPercent(cp)}%`
      el('score').textContent = barText(cp)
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
  el('cut').addEventListener('click', () => {
    if (el('cut').textContent !== 'Sure?') return void (el('cut').textContent = 'Sure?')
    keepUndo(() => tree.cut())
    draw()
  })
  el('arrow').addEventListener('change', () => void look(tree.now.fen))
  function flip(to = !el('column').classList.contains('flipped')) {
    el('column').classList.toggle('flipped', to)
    el('evalbar').classList.toggle('flipped', to)
    ground.set({ orientation: to ? 'black' : 'white' })
  }
  el('flip').addEventListener('click', () => flip())
  function unfold(on: boolean) {
    el('details').hidden = !on
    el('toggle').textContent = on ? 'Fewer tools' : 'More tools'
    el('toggle').setAttribute('aria-expanded', String(on))
  }
  unfold(getPref('analysis-tools') === 'on')
  el('toggle').addEventListener('click', () => {
    const on = !!el('details').hidden
    unfold(on)
    setPref('analysis-tools', on ? 'on' : 'off')
    if (on) el('details').scrollIntoView({ block: 'nearest' })
  })
  /** Call before putting something else on the board, so it can be undone. */
  function keepUndo(then: () => void) {
    const before = { board: tree.board, editing }
    then() // throws if it can't
    undone = before.board.moves.length || before.board.lines || before.board.start !== INITIAL_FEN ? before : undefined
  }
  el('first').addEventListener('click', () => go(0))
  el('reset').addEventListener('click', () => {
    if (undone) {
      tree.open(undone.board!)
      editing = undone.editing
      undone = undefined
    } else
      keepUndo(() => {
        tree.reset()
        editing = undefined
      })
    draw()
  })
  el('paste').addEventListener('submit', (event) => {
    event.preventDefault()
    try {
      const fen = readFen(el<HTMLInputElement>('fen').value)
      keepUndo(() => tree.reset(fen))
      editing = undefined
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
  flip(side === 'black')
  draw()
  const noLongerClosing = onClosing(writeLast)

  return () => {
    closed = true
    noLongerClosing()
    void writeLast()
    document.removeEventListener('keydown', onKey)
    live.close()
    ground.destroy()
  }
}
