// The Openings screen: pick one, read what it is for, be shown each line, then play it from memory.
import { games, type Mine } from '../explore/mine'
import { jsonFile } from '../jsonFile'
import { today, type Progress } from '../practice/puzzles'
import '../practice/practice.css'
import { createSolver } from '../puzzles/solver'
import '../puzzles/puzzles.css'
import '../review/review.css'
import { mountGuide, written } from './guide'
import { answered, choose, LINES, spot, state, yours, type Line, type State } from './lines'
import { OPENINGS, type Opening } from './openings'
import { OWN, ownFile, ownLines, strays, type Own } from './own'
import { trained } from '../today/store'
import './openings.css'

export const openingsFile = jsonFile<Progress>('openings.json', 'openings', (saved) =>
  saved && typeof saved === 'object' && !Array.isArray(saved) && Object.values(saved).every((p: any) => Number.isInteger(p?.level) && Number.isInteger(p?.due)))

const SAID: Record<State, string> = { new: 'New', due: 'To review', learned: '✓ Learned', resting: 'Started' }
const plural = (n: number) => `${n} line${n === 1 ? '' : 's'}`

const STRAYS = 5 // shown at most

/** `analyse` opens the Analysis board. `first` is an opening to show, or one of your own lines to practice right away. Call the returned function before removing it. */
export function mountOpenings(root: HTMLElement, mine: Mine, analyse: () => void, first?: string) {
  let progress: Progress = {}
  let own: Own[] = []
  let all: Line[] = LINES // with your own
  let closed = false
  let closeTrainer: (() => void) | undefined
  const count = (lines: Line[], wanted: string) => lines.filter((l) => state(l, progress, today()) === wanted).length

  function list() {
    closeTrainer?.()
    closeTrainer = undefined
    const due = count(all, 'due')
    // Nothing to review: go on with an opening you have begun, or begin the next one.
    const fresh = (o: Opening) => LINES.filter((l) => l.opening === o && state(l, progress, today()) === 'new').length
    const size = (o: Opening) => LINES.filter((l) => l.opening === o).length
    const begun = OPENINGS.find((o) => fresh(o) && fresh(o) < size(o))
    const onto = begun ?? OPENINGS.find(fresh)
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
        <p class="quiet">Pick one to see its goal, its variations, and why each move works. Then you play it from memory. It comes back later, right when you might forget it.</p>
        ${due ? `<button class="primary" data-id="review">Review ${plural(due)}</button>` : onto ? `<button class="primary" data-id="onto" data-opening="${onto.id}">${begun ? 'Continue' : 'Start'}: ${onto.name}</button>` : ''}
        <section data-id="strays" hidden><h3>Where you leave your lines</h3><p class="quiet">From your own games. Another move can be fine too, but these are not the ones you are learning.</p><ul></ul></section>
        <h3>Your own lines</h3>
        <p class="quiet">${own.length ? 'Drilled just like the others.' : 'In Analysis, play a line and press Save as opening line, under More tools.'} <button data-id="analyse">Open Analysis</button></p>
        <ul class="own" data-id="own"></ul>
        ${(['white', 'black'] as const).map((side) => `<h3>Play as ${side === 'white' ? 'White' : 'Black'}</h3><div class="grid">${OPENINGS.filter((o) => o.side === side).map(card).join('')}</div>`).join('')}
      </div>`
    root.querySelector('[data-id=review]')?.addEventListener('click', () => train())
    for (const button of root.querySelectorAll<HTMLElement>('[data-opening]'))
      button.addEventListener('click', () => guide(OPENINGS.find((o) => o.id === button.dataset.opening)!))
    root.querySelector('[data-id=analyse]')!.addEventListener('click', analyse)
    drawOwn()
    drawStrays()
  }

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text: string) => Object.assign(document.createElement(tag), { textContent: text })

  /** Names and notes are typed by you, so as text. */
  function drawOwn() {
    root.querySelector('[data-id=own]')!.replaceChildren(
      ...own.map((saved) => {
        const item = document.createElement('li')
        const line = all.find((l) => l.alt === saved.id && l.opening === OWN[saved.side])
        const open = document.createElement('button')
        open.className = 'variation'
        open.disabled = !line
        open.append(
          make('strong', saved.name),
          make('small', line ? `As ${saved.side === 'white' ? 'White' : 'Black'} · ${SAID[state(line, progress, today())]}` : 'Can’t be read'),
          make('span', line ? written(line.moves) : saved.moves),
        )
        open.addEventListener('click', () => train(line!.opening, line))
        const edit = make('button', 'Edit')
        edit.addEventListener('click', () => item.replaceChildren(editor(saved, () => item.replaceChildren(open, edit))))
        item.append(open, edit)
        return item
      }),
    )
  }

  let storing = false // one change at a time: a second one would bring the first back
  /** The name and note of one of your lines, to change, and the way to delete it. */
  function editor(saved: Own, cancel: () => void) {
    const form = document.createElement('form')
    const field = (label: string, value: string, maxLength: number) => {
      const [wrap, input] = [make('label', label), Object.assign(document.createElement('input'), { value, maxLength, autocomplete: 'off' })]
      wrap.append(input)
      form.append(wrap)
      return input
    }
    const [name, note] = [field('Name', saved.name, 60), field('Why you play it', saved.note, 200)]
    name.required = true
    const [save, stop, bin] = [make('button', 'Save'), make('button', 'Cancel'), make('button', 'Delete line')]
    bin.className = 'risky'
    stop.type = bin.type = 'button'
    const problem = make('p', '')
    problem.className = 'problem'
    const row = make('div', '')
    row.className = 'tools'
    row.append(save, stop, bin)
    form.append(problem, row)
    const store = (next: Own[]) => {
      if (storing) return
      storing = true
      ownFile.write(next).then(
        () => {
          if (closed) return
          use(next)
          if (root.querySelector('[data-id=own]')) list()
        },
        (error) => (problem.textContent = `Could not save: ${error instanceof Error ? error.message : error}`),
      ).finally(() => (storing = false))
    }
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      if (name.value.trim()) store(own.map((o) => (o === saved ? { ...o, name: name.value.trim(), note: note.value.trim() } : o)))
    })
    stop.addEventListener('click', cancel)
    bin.addEventListener('click', () => {
      if (bin.textContent === 'Delete line') return void (bin.textContent = 'Sure?')
      store(own.filter((o) => o !== saved))
    })
    return form
  }

  function drawStrays() {
    const section = root.querySelector<HTMLElement>('[data-id=strays]')
    if (!section) return // another page is open
    // The lines you know: your own, and those you have begun.
    const found = strays(all.filter((l) => l.opening.id === 'own' || state(l, progress, today()) !== 'new'), mine.at).slice(0, STRAYS)
    section.hidden = !found.length
    section.querySelector('ul')!.replaceChildren(
      ...found.map(({ line, step, played }) => {
        const n = games(played)
        const item = document.createElement('li')
        const text = make('p', `After ${written(line.moves.slice(0, step))}, you played ${played.san} in ${n} ${n === 1 ? 'game' : 'games'}. ${line.name} plays ${line.moves[step].san}.`)
        const button = make('button', 'Practice')
        button.addEventListener('click', () => train(line.opening, line))
        item.append(text, button)
        return item
      }),
    )
  }

  function use(saved: Own[]) {
    own = saved
    all = [...LINES, ...ownLines(saved)]
  }

  function guide(opening: Opening) {
    closeTrainer?.()
    const lines = LINES.filter((l) => l.opening === opening)
    const [due, fresh] = ['due', 'new'].map((s) => count(lines, s))
    closeTrainer = mountGuide(root, opening, {
      said: (line) => SAID[state(line, progress, today())],
      go: due ? `Review ${plural(due)}` : fresh === lines.length ? 'Start learning' : fresh ? 'Learn the next variation' : 'Practice a variation',
      train: (line) => train(opening, line),
      back: list,
    })
    root.closest('.screen')?.scrollTo(0, 0)
  }

  /** One opening, starting with `first` if given, or everything due. */
  function train(opening?: Opening, first?: Line) {
    closeTrainer?.()
    root.innerHTML = `
      <div class="review practice puzzles trainer">
        <div class="column" data-id="host"></div>
        <div class="panel report">
          <button data-id="leave">‹ ${opening && opening.id !== 'own' ? opening.name : 'All openings'}</button>
          <div><small data-id="opening"></small><h3 data-id="name"></h3></div>
          <p data-id="line"></p>
          <p data-id="played" class="played"></p>
          <h3 data-id="ask"></h3>
          <p class="verdict" data-id="verdict" role="status"></p>
          <p data-id="reply" class="quiet"></p>
          <p data-id="why" class="why"></p>
          <p data-id="about" class="quiet"></p>
          <button data-id="show">Show the move</button>
          <button data-id="again">Explain it again</button>
          <button class="primary" data-id="next" hidden></button>
        </div>
      </div>`
    const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`[data-id="${id}"]`)!
    const [show, next, again] = ['show', 'next', 'again'].map((id) => el<HTMLButtonElement>(id))
    const pool = all.filter((l) => !opening || l.opening === opening)
    let line: Line
    let teaching = false // showing the moves, before you play them from memory
    let missed = new Set<number>() // moves you needed help with this time
    let now = 0 // the move you are to find
    let then = () => {}

    const verdict = (text: string, tone: 'good' | 'bad' | '' = '') => {
      el('verdict').textContent = text
      el('verdict').dataset.tone = tone
    }
    const moves = (upTo: number) => written(line.moves.slice(0, upTo))
    const why = (step: number) => line.moves[step].why ?? ''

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
        el('about').textContent = `Move ${nth} of ${yours(line).length}.`
        const reply = line.moves[step - 1]
        el('reply').textContent = teaching && reply?.why ? `${line.opening.side === 'white' ? 'Black' : 'White'}’s ${reply.san}: ${reply.why}` : ''
        el('why').textContent = teaching ? why(step) : ''
        show.disabled = teaching
        if (teaching) solver.hint(true)
      },
      moved(san, right, step) {
        show.disabled = true
        if (right) {
          if (!teaching && !missed.has(step)) learn(step, true)
          return verdict(teaching ? '' : `${san} is right. ${why(step)}`, 'good')
        }
        miss(step)
        // Another move is often fine too, so it is not called a mistake.
        verdict(`This line plays ${line.moves[step].san} here, not ${san}. ${why(step)}`, 'bad')
        solver.hint(true)
      },
      scored() {},
      done() {
        void trained().catch(() => {})
        el('played').textContent = moves(line.moves.length)
        show.hidden = true
        again.hidden = teaching
        next.hidden = false
        el('about').textContent = el('reply').textContent = el('why').textContent = ''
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
          const left = count(all, 'due')
          if (opening || left) offer('Next line', () => deal(line))
          else {
            el('about').textContent = 'Nothing else to review today.'
            offer('Done', leave)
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
      show.hidden = again.hidden = teaching
      show.disabled = true
      next.hidden = true
      verdict(teaching ? 'New line. Follow the arrows.' : '')
      el('opening').textContent = `${line.opening.name}, as ${line.opening.side === 'white' ? 'White' : 'Black'}`
      el('name').textContent = line.name
      el('line').textContent = line.about
      for (const id of ['ask', 'about', 'played', 'reply', 'why']) el(id).textContent = ''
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
      verdict(`This line plays ${line.moves[now].san} here. ${why(now)}`)
      solver.hint(true)
    })
    next.addEventListener('click', () => then())
    again.addEventListener('click', () => start(line, true))
    const leave = () => (opening && opening.id !== 'own' ? guide(opening) : list())
    el('leave').addEventListener('click', leave)
    closeTrainer = solver.close
    if (first) start(first, state(first, progress, today()) === 'new')
    else deal()
  }

  root.innerHTML = '<p>Loading…</p>'
  Promise.all([openingsFile.read(), ownFile.read()]).then(
    ([saved, lines]) => {
      if (closed) return
      progress = saved ?? {}
      use(lines ?? [])
      list()
      const wanted = first && all.find((l) => l.alt === first && l.opening.id === 'own')
      const shown = OPENINGS.find((o) => o.id === first)
      if (wanted) train(wanted.opening, wanted)
      else if (shown) guide(shown)
      mine.load().then(() => closed || drawStrays(), () => {}) // without your games, the rest still works
    },
    (error) => closed || (root.firstElementChild!.textContent = `Could not open your openings: ${error instanceof Error ? error.message : error}`),
  )
  return () => {
    closed = true
    closeTrainer?.()
  }
}
