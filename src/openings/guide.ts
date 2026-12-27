// The page about one opening: what it is for, its variations, and a board to look at them on.
import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import { makeFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
import { position } from '../coach/facts'
import { playMove } from '../sound'
import { LINES, named, type Line, type Move } from './lines'
import type { Opening } from './openings'

const STEP_MS = 700

export const written = (moves: Move[]) => moves.map((m, i) => (i % 2 ? m.san : `${i / 2 + 1}. ${m.san}`)).join(' ')

interface Actions {
  /** What to say about a line, such as "Learned". */
  said: (line: Line) => string
  /** The button that goes on with this opening. */
  go: string
  /** Trains one line, or whatever comes next. */
  train: (line?: Line) => void
  back: () => void
}

/** Call the returned function before removing it. */
export function mountGuide(root: HTMLElement, opening: Opening, { said, go, train, back }: Actions) {
  const lines = LINES.filter((l) => l.opening === opening)
  const rows = (alt: boolean) =>
    lines
      .map((l, i) => (!!l.alt === alt ? `<button class="variation" data-line="${i}"><strong>${l.name}</strong><small>${said(l)}</small><span>${l.about}</span></button>` : ''))
      .join('')
  // Our own words only, so safe as HTML.
  root.innerHTML = `
    <div class="review practice puzzles trainer guide-page">
      <div class="column">
        <div class="board"></div>
        <div class="shown"><button data-id="less" aria-label="One move back">‹</button><p data-id="shown" role="status"></p><button data-id="more-moves" aria-label="One move on">›</button></div>
      </div>
      <div class="panel report">
        <div class="top"><button data-id="leave">‹ All openings</button><button data-id="jump">Jump to variations</button>
          <h2>${opening.name} <small>As ${opening.side === 'white' ? 'White' : 'Black'}</small></h2></div>
        <button class="primary" data-id="go">${go}</button>
        <h3>The goal</h3><p>${opening.goal}</p>
        <h3>Your plans</h3><ul>${opening.plans.map((p) => `<li>${p}</li>`).join('')}</ul>
        <h3>Watch out for</h3><p>${opening.watch}</p>
        <h3 data-id="variations" tabindex="-1">The variations</h3><p class="quiet">Pick one to learn it. Every move is explained.</p>${rows(false)}
        ${lines.some((l) => l.alt) ? `<h3>Other ways to play it</h3><p class="quiet">Here you choose a different move from the main lines.</p>${rows(true)}` : ''}
        <details><summary>Every named variation</summary><p class="quiet">Pick one to see it on the board. These have names, but no explanations.</p><div data-id="named"></div></details>
      </div>
    </div>`
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`[data-id="${id}"]`)!
  const ground = Chessground(root.querySelector<HTMLElement>('.board')!, { viewOnly: true, orientation: opening.side })
  let name = opening.name
  let moves: Move[] = lines[0].moves.slice(0, opening.roots[0].split(' ').length)
  let at = moves.length
  let timer: ReturnType<typeof setInterval> | undefined

  function draw() {
    const last = moves[at - 1]
    const pos = position((last ?? moves[0]).fenBefore)
    if (last) pos.play(parseUci(last.uci)!)
    ground.set({ fen: makeFen(pos.toSetup()), turnColor: pos.turn, check: pos.isCheck(), lastMove: last ? [last.uci.slice(0, 2) as Key, last.uci.slice(2, 4) as Key] : [] })
    el('shown').replaceChildren(Object.assign(document.createElement('b'), { textContent: name }), ` ${written(moves.slice(0, at))}`)
    el<HTMLButtonElement>('less').disabled = !at
    el<HTMLButtonElement>('more-moves').disabled = at === moves.length
  }
  function go_(by: number) {
    if (!moves[at + (by > 0 ? 0 : -1)]) return clearInterval(timer)
    at += by
    if (by > 0) playMove(moves[at - 1].san)
    draw()
  }
  const turn = (by: number) => {
    clearInterval(timer)
    go_(by)
  }
  /** Plays a variation out on the board. */
  function show(what: { name: string; moves: Move[] }) {
    ;({ name, moves } = what)
    at = 0
    draw()
    clearInterval(timer)
    timer = setInterval(() => go_(1), STEP_MS)
  }

  el('less').addEventListener('click', () => turn(-1))
  el('more-moves').addEventListener('click', () => turn(1))
  el('leave').addEventListener('click', back)
  el('jump').addEventListener('click', () => {
    el('variations').scrollIntoView({ block: 'start' })
    el('variations').focus({ preventScroll: true })
  })
  el('go').addEventListener('click', () => train())
  for (const button of root.querySelectorAll<HTMLElement>('[data-line]')) button.addEventListener('click', () => train(lines[Number(button.dataset.line)]))
  const details = root.querySelector('details')!
  details.addEventListener('toggle', () => {
    if (!details.open || el('named').childElementCount) return
    const all = named(opening)
    details.querySelector('summary')!.textContent = `Every named variation (${all.length})`
    el('named').append(
      ...all.map((v) => {
        const button = document.createElement('button')
        button.textContent = v.name
        button.addEventListener('click', () => {
          for (const other of el('named').children) other.removeAttribute('aria-current')
          button.setAttribute('aria-current', 'true')
          show(v)
          if (matchMedia('(max-width: 1000px)').matches) root.querySelector('.board')!.scrollIntoView({ block: 'nearest' })
        })
        return button
      }),
    )
  })
  const onKey = (event: KeyboardEvent) => {
    if (document.querySelector('dialog[open]') || event.target instanceof HTMLInputElement || event.metaKey || event.ctrlKey || event.altKey) return
    if (event.key === 'ArrowLeft') turn(-1)
    if (event.key === 'ArrowRight') turn(1)
  }
  document.addEventListener('keydown', onKey)
  draw()

  return () => {
    clearInterval(timer)
    document.removeEventListener('keydown', onKey)
    ground.destroy()
  }
}
