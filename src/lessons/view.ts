// The Lessons screen: pick one, and go through it a move at a time.
import { jsonFile } from '../jsonFile'
import '../openings/openings.css'
import { did } from '../plan/store'
import '../practice/practice.css'
import { createSolver } from '../puzzles/solver'
import '../puzzles/puzzles.css'
import '../review/review.css'
import { trained } from '../today/store'
import { FIRST, LESSONS, read, type Lesson } from './lessons'
import './lessons.css'

const PIECES: Record<string, string> = { N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' }
/** For someone who can't read chess notation yet: "the knight from g1 to f3". */
const inWords = ({ san, uci }: ReturnType<typeof read>[number]) =>
  `${san.startsWith('O-O') ? 'the king' : `the ${PIECES[san[0]] ?? 'pawn'}`} from ${uci.slice(0, 2)} to ${uci.slice(2, 4)}`

/** How many steps of each lesson you have done. */
type Done = Record<string, number>
export const lessonsFile = jsonFile<Done>('lessons.json', 'lessons', (saved) =>
  saved && typeof saved === 'object' && !Array.isArray(saved) && Object.values(saved).every((n) => Number.isInteger(n) && Number(n) >= 0))

/** `practice` opens puzzles of a theme. `first` is a lesson to open right away. Call the returned function before removing it. */
export function mountLessons(root: HTMLElement, practice: (theme: string) => void, first?: string) {
  let done: Done = {}
  let closed = false
  let closeLesson: (() => void) | undefined
  const finished = (l: Lesson) => (done[l.id] ?? 0) >= l.steps.length

  function list() {
    closeLesson?.()
    closeLesson = undefined
    const left = LESSONS.find((l) => done[l.id] && !finished(l)) ?? LESSONS.find((l) => !finished(l) && (l.id !== FIRST || !Object.keys(done).length)) // no need for it once you have learned more
    const card = (l: Lesson) => {
      const at = Math.min(done[l.id] ?? 0, l.steps.length)
      const said = finished(l) ? '✓ Done' : at ? `<b>${at} of ${l.steps.length} steps</b>` : `${l.steps.length} steps`
      return `<button class="opening-card" data-lesson="${l.id}"><strong>${l.name}</strong><span>${l.about}</span><small>${said}</small><i style="--share:${(at / l.steps.length) * 100}%"></i></button>`
    }
    // Our own words and numbers only, so safe as HTML.
    root.innerHTML = `
      <div class="page openings">
        <h2>Lessons</h2>
        <p class="quiet">A few minutes each. You are shown an idea, then you find it yourself.</p>
        ${left ? `<button class="primary" data-id="review">${done[left.id] ? 'Continue' : 'Start'}: ${left.name}</button>` : ''}
        ${[...new Set(LESSONS.map((l) => l.group))].map((group) => `<h3>${group}</h3><div class="grid">${LESSONS.filter((l) => l.group === group).map(card).join('')}</div>`).join('')}
      </div>`
    root.querySelector('[data-id=review]')?.addEventListener('click', () => open(left!))
    for (const button of root.querySelectorAll<HTMLElement>('[data-lesson]'))
      button.addEventListener('click', () => open(LESSONS.find((l) => l.id === button.dataset.lesson)!))
  }

  function open(lesson: Lesson) {
    closeLesson?.()
    root.innerHTML = `
      <div class="review practice puzzles lesson">
        <div class="column" data-id="host"></div>
        <div class="panel report">
          <button data-id="leave">‹ All lessons</button>
          <div><small data-id="count"></small><h3>${lesson.name}</h3></div>
          <progress data-id="bar" max="${lesson.steps.length}" aria-label="Steps done"></progress>
          <p class="teach" data-id="text"></p>
          <h3 data-id="ask"></h3>
          <p class="verdict" data-id="verdict" role="status"></p>
          <button data-id="hint">Hint</button>
          <button data-id="practice" hidden>Practice with puzzles</button>
          <button class="primary" data-id="next" hidden></button>
        </div>
      </div>`
    const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`[data-id="${id}"]`)!
    const [hint, next, puzzles] = ['hint', 'next', 'practice'].map((id) => el<HTMLButtonElement>(id))
    let at = finished(lesson) ? 0 : (done[lesson.id] ?? 0)
    let moves: ReturnType<typeof read>
    let now = 0 // the move you are to find
    let then = () => {}

    const verdict = (text: string, tone: 'good' | 'bad' | '' = '') => {
      el('verdict').textContent = text
      el('verdict').dataset.tone = tone
    }
    const solver = createSolver(el('host'), {
      ready(_, step) {
        now = step
        const { show, arrows, fen } = lesson.steps[at]
        el('ask').textContent = show ? `Play ${moves[step].san}: ${inWords(moves[step])}` : `Your move, as ${fen.split(' ')[1] === 'w' ? 'White' : 'Black'}`
        hint.disabled = false
        hint.textContent = 'Hint'
        if (show) solver.hint(true, step ? [] : arrows?.split(' '))
      },
      moved(san, right) {
        hint.disabled = right
        if (right) return verdict(`${san} is right.`, 'good')
        // It may be a fine move, so it is not called a mistake.
        verdict(`${san} is not the move this lesson is after. Try again.`, 'bad')
      },
      scored() {},
      done() {
        const last = at === lesson.steps.length - 1
        if (at + 1 > (done[lesson.id] ?? 0)) {
          done = { ...done, [lesson.id]: at + 1 }
          lessonsFile.write(done).catch((error) => closed || (el('ask').textContent = `Could not save: ${error}`))
        }
        if (last) {
          void trained().catch(() => {})
          did({ lesson: lesson.id }).catch((error) => closed || (el('ask').textContent = `Could not save your plan: ${error}`))
        }
        el<HTMLProgressElement>('bar').value = at + 1
        verdict(lesson.steps[at].after, 'good')
        el('ask').textContent = last ? 'Lesson complete!' : 'That’s it!'
        hint.hidden = true
        puzzles.hidden = !last || !lesson.theme
        next.hidden = false
        const following = LESSONS[LESSONS.indexOf(lesson) + 1]
        next.textContent = !last ? 'Next' : following ? `Next: ${following.name}` : 'All lessons'
        then = !last ? () => start(at + 1) : following ? () => open(following) : list
        next.focus()
      },
    })

    function start(step: number) {
      at = step
      const { fen, say, show } = lesson.steps[at]
      moves = read(lesson.steps[at])
      el('count').textContent = `Step ${at + 1} of ${lesson.steps.length}`
      el<HTMLProgressElement>('bar').value = at
      el('text').textContent = say
      verdict('')
      next.hidden = puzzles.hidden = true
      hint.hidden = !!show
      solver.load({ id: '', fen, moves: moves.map((m) => m.uci), rating: 0, themes: [] }, 0, true)
    }

    hint.addEventListener('click', () => {
      const whole = hint.textContent !== 'Hint' // the second time, the move itself
      solver.hint(whole)
      verdict(whole ? `The move is ${moves[now].san}.` : 'Move this piece.')
      hint.textContent = 'Show the move'
      hint.disabled = whole
    })
    puzzles.addEventListener('click', () => practice(lesson.theme!))
    next.addEventListener('click', () => then())
    el('leave').addEventListener('click', list)
    closeLesson = solver.close
    start(at)
  }

  root.innerHTML = '<p>Loading…</p>'
  lessonsFile.read().then(
    (saved) => {
      if (closed) return
      done = saved ?? {}
      const wanted = LESSONS.find((l) => l.id === first)
      if (wanted) open(wanted)
      else list()
    },
    (error) => closed || (root.firstElementChild!.textContent = `Could not open your lessons: ${error instanceof Error ? error.message : error}`),
  )
  return () => {
    closed = true
    closeLesson?.()
  }
}
