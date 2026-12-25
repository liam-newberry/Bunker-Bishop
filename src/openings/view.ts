// The Openings screen: pick one, be shown each line, then play it from memory.
import { jsonFile } from '../jsonFile'
import { today, type Progress } from '../practice/puzzles'
import '../practice/practice.css'
import { createSolver } from '../puzzles/solver'
import '../puzzles/puzzles.css'
import '../review/review.css'
import { answered, choose, LINES, spot, state, yours, type Line } from './lines'
import { OPENINGS, type Opening } from './openings'
import { trained } from '../today/store'
import './openings.css'

export const openingsFile = jsonFile<Progress>('openings.json', 'openings', (saved) =>
  saved && typeof saved === 'object' && !Array.isArray(saved) && Object.values(saved).every((p: any) => Number.isInteger(p?.level) && Number.isInteger(p?.due)))

const plural = (n: number) => `${n} line${n === 1 ? '' : 's'}`

/** Call the returned function before removing it. */
export function mountOpenings(root: HTMLElement) {
  let progress: Progress = {}
  let closed = false
  let closeTrainer: (() => void) | undefined
  const count = (lines: Line[], wanted: string) => lines.filter((l) => state(l, progress, today()) === wanted).length

  function list() {
    closeTrainer?.()
    closeTrainer = undefined
    const due = count(LINES, 'due')
    const card = (o: Opening) => {
      const lines = LINES.filter((l) => l.opening === o)
      const [waiting, fresh, learned] = ['due', 'new', 'learned'].map((s) => count(lines, s))
      const said = [
        `${lines.length - fresh} of ${plural(lines.length)} started`,
        ...(learned ? [`${learned} learned`] : []),
        ...(waiting ? [`<b>${waiting} to review</b>`] : []),
      ]
      return `<button class="opening-card" data-opening="${o.id}"><strong>${o.name}</strong><span>${o.idea}</span><small>${said.join(' · ')}</small><i style="--share:${((lines.length - fresh) / lines.length) * 100}%"></i></button>`
    }
    // Our own words and numbers only, so safe as HTML.
    root.innerHTML = `
      <div class="page openings">
        <h2>Openings</h2>
        <p class="quiet">Pick one. You are shown each line, then you play it from memory. It comes back later, right when you might forget it.</p>
        ${due ? `<button class="primary" data-id="review">Review ${plural(due)}</button>` : ''}
        ${(['white', 'black'] as const).map((side) => `<h3>Play as ${side === 'white' ? 'White' : 'Black'}</h3><div class="grid">${OPENINGS.filter((o) => o.side === side).map(card).join('')}</div>`).join('')}
      </div>`
    root.querySelector('[data-id=review]')?.addEventListener('click', () => train())
    for (const button of root.querySelectorAll<HTMLElement>('[data-opening]'))
      button.addEventListener('click', () => train(OPENINGS.find((o) => o.id === button.dataset.opening)))
  }

  /** One opening, or everything due. */
  function train(opening?: Opening) {
    root.innerHTML = `
      <div class="review practice puzzles trainer">
        <div class="column" data-id="host"></div>
        <div class="panel report">
          <button data-id="leave">‹ All openings</button>
          <div><small data-id="opening"></small><h3 data-id="name"></h3></div>
          <p data-id="played" class="played"></p>
          <h3 data-id="ask"></h3>
          <p class="verdict" data-id="verdict" role="status"></p>
          <p data-id="about"></p>
          <button data-id="show">Show the move</button>
          <button class="primary" data-id="next" hidden></button>
        </div>
      </div>`
    const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`[data-id="${id}"]`)!
    const [show, next] = [el<HTMLButtonElement>('show'), el<HTMLButtonElement>('next')]
    const pool = LINES.filter((l) => !opening || l.opening === opening)
    let line: Line
    let teaching = false // showing the moves, before you play them from memory
    let missed = new Set<number>() // moves you needed help with this time
    let now = 0 // the move you are to find
    let then = () => {}

    const verdict = (text: string, tone: 'good' | 'bad' | '' = '') => {
      el('verdict').textContent = text
      el('verdict').dataset.tone = tone
    }
    const moves = (upTo: number) => line.moves.slice(0, upTo).map((m, i) => (i % 2 ? m.san : `${i / 2 + 1}. ${m.san}`)).join(' ')

    function learn(step: number, right: boolean) {
      progress = answered(progress, spot(line, line.moves[step]), right, today())
      openingsFile.write(progress).catch((error) => closed || (el('about').textContent = `Could not save: ${error}`))
    }
    function miss(step: number) {
      if (teaching || missed.has(step)) return
      missed.add(step)
      learn(step, false)
    }

    const solver = createSolver(el('host'), {
      ready(_, step) {
        now = step
        el('played').textContent = moves(step)
        const nth = yours(line).indexOf(line.moves[step]) + 1
        el('ask').textContent = teaching ? `Play ${line.moves[step].san}` : 'Your move'
        el('about').textContent = `Move ${nth} of ${yours(line).length}.${teaching ? ` ${line.opening.idea}` : ''}`
        show.disabled = teaching
        if (teaching) solver.hint(true)
      },
      moved(san, right, step) {
        show.disabled = true
        if (right) {
          if (!teaching && !missed.has(step)) learn(step, true)
          return verdict(teaching ? '' : `${san} is right.`, 'good')
        }
        miss(step)
        // Another move is often fine too, so it is not called a mistake.
        verdict(`This line plays ${line.moves[step].san} here, not ${san}.`, 'bad')
        solver.hint(true)
      },
      scored() {},
      done() {
        void trained().catch(() => {})
        el('played').textContent = moves(line.moves.length)
        show.hidden = true
        next.hidden = false
        el('about').textContent = ''
        if (teaching) {
          el('ask').textContent = 'Now from memory'
          verdict('')
          offer('Play it from memory', () => start(line, false))
        } else if (missed.size) {
          el('ask').textContent = `${missed.size} to work on`
          verdict('Once more, to make it stick.')
          offer('Try it again', () => start(line, false))
        } else {
          el('ask').textContent = 'Line complete!'
          verdict('Every move from memory.', 'good')
          const left = count(LINES, 'due')
          if (opening || left) offer('Next line', () => deal(line))
          else {
            el('about').textContent = 'Nothing else to review today.'
            offer('Done', list)
          }
        }
      },
    })
    function offer(text: string, action: () => void) {
      next.textContent = text
      then = action
      next.focus()
    }

    function start(chosen: Line, teach: boolean) {
      line = chosen
      teaching = teach
      missed = new Set()
      show.hidden = teaching
      show.disabled = true
      next.hidden = true
      verdict(teaching ? 'New line. Follow the arrows.' : '')
      el('opening').textContent = `${line.opening.name}, as ${line.opening.side === 'white' ? 'White' : 'Black'}`
      el('name').textContent = line.name
      el('ask').textContent = el('about').textContent = el('played').textContent = ''
      const [first] = line.moves
      solver.load({ id: '', fen: first.fenBefore, moves: line.moves.map((m) => m.uci), rating: 0, themes: [] }, 600, line.opening.side === 'white')
    }
    function deal(last?: Line) {
      const chosen = choose(pool, progress, today(), last)
      start(chosen, state(chosen, progress, today()) === 'new')
    }

    show.addEventListener('click', () => {
      miss(now)
      show.disabled = true
      verdict(`This line plays ${line.moves[now].san} here.`)
      solver.hint(true)
    })
    next.addEventListener('click', () => then())
    el('leave').addEventListener('click', list)
    closeTrainer = solver.close
    deal()
  }

  root.innerHTML = '<p>Loading…</p>'
  openingsFile.read().then(
    (saved) => {
      if (closed) return
      progress = saved ?? {}
      list()
    },
    (error) => closed || (root.firstElementChild!.textContent = `Could not open your openings: ${error instanceof Error ? error.message : error}`),
  )
  return () => {
    closed = true
    closeTrainer?.()
  }
}
