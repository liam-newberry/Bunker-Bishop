// The Puzzles screen: rated puzzles, one theme at a time, the puzzle of the day, and Rush.
import { today } from '../practice/puzzles'
import { getPref, setPref } from '../prefs'
import { changeText } from '../rated/view'
import '../review/review.css'
import '../practice/practice.css'
import { chart } from '../screens'
import { GOAL } from '../plan/plan'
import { did } from '../plan/store'
import { trained } from '../today/store'
import { choose, daily, FRESH, run, score, solveDaily, themeGroups, themeName, type Puzzle, type Saved } from './puzzles'
import { createRush, LENGTHS } from './rush'
import { createSolver } from './solver'
import { allPuzzles, readPuzzles, writePuzzles } from './store'
import './puzzles.css'

const MODES = ['Rated', 'Themes', 'Daily', 'Rush'] as const
type Mode = (typeof MODES)[number]

/** Call the returned function before removing it. */
export function mountPuzzles(root: HTMLElement) {
  root.innerHTML = `
    <div class="review practice puzzles">
      <div class="column" data-id="host"></div>
      <div class="panel report">
        <fieldset class="chips seg" aria-label="Kind of puzzle">${MODES.map((m) => `<label><input type="radio" name="puzzles" value="${m}" /><span>${m}</span></label>`).join('')}</fieldset>
        <fieldset class="chips seg lengths" data-id="lengths" aria-label="Length" hidden>${Object.keys(LENGTHS).map((l) => `<label><input type="radio" name="length" value="${l}" /><span>${l}</span></label>`).join('')}</fieldset>
        <div class="race" data-id="race" hidden><b data-id="clock" role="timer"></b><span data-id="lives"></span></div>
        <div class="elo"><small data-id="label"></small><b data-id="number">…</b><small data-id="record"></small></div>
        <select data-id="theme" aria-label="Theme" hidden></select>
        <h3 data-id="ask"></h3>
        <p data-id="about"></p>
        <p class="verdict" data-id="verdict" role="status"></p>
        <div class="results" data-id="results"></div>
        <div class="tools" data-id="tools">
          <button data-id="hint">Hint</button>
          <button data-id="answer">Show answer</button>
        </div>
        <button data-id="again" hidden>Try again</button>
        <button class="primary" data-id="next" hidden>Next puzzle</button>
      </div>
    </div>`
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`[data-id="${id}"]`)!
  const [hint, reveal, again, next, themes] = [el<HTMLButtonElement>('hint'), el<HTMLButtonElement>('answer'), el<HTMLButtonElement>('again'), el<HTMLButtonElement>('next'), el<HTMLSelectElement>('theme')]
  let all: Puzzle[] = []
  let saved: Saved = FRESH
  let mode: Mode = MODES.find((m) => m === getPref('puzzles')) ?? 'Rated'
  let closed = false
  let given: string | undefined // what happened to your Elo
  let missed = false
  const seen = new Set<string>() // in Themes, since this screen opened

  function verdict(text: string, tone: 'good' | 'bad' | '' = '') {
    el('verdict').textContent = text
    el('verdict').dataset.tone = tone
  }

  function keep(now: Saved) {
    saved = now
    writePuzzles(now).catch((error) => closed || (el('about').textContent = `Could not save: ${error}`))
  }

  /** The box at the top. */
  function paint() {
    if (mode === 'Rush') return // it has its own
    const { rating, tries } = saved
    const streak = saved.daily && saved.daily.day >= today() - 1 ? saved.daily.streak : 0
    const solved = tries.filter((t) => t.score).length
    el('label').textContent = mode === 'Daily' ? 'Days in a row' : 'Puzzle Elo'
    el('number').textContent = String(mode === 'Daily' ? streak : rating)
    el('record').textContent =
      mode === 'Daily' ? (saved.daily?.day === today() ? 'Done for today' : 'Solve it to add a day')
      : mode === 'Themes' ? 'Theme practice does not change it'
      : tries.length ? `${solved} of ${tries.length} solved, ${run(tries)} in a row` : 'Solve puzzles to move it'
  }

  let dealt = today() // the day of the puzzle on the board, which may be solved after midnight
  let onBoard: string | undefined
  const solver = createSolver(el('host'), {
    ready(p) {
      const side = p.fen.split(' ')[1] === 'w' ? 'Black' : 'White'
      el('ask').textContent = `${side} to move`
      if (rush.running) return
      hint.disabled = reveal.disabled = false
    },
    scored(p, solved) {
      if (rush.running) return rush.scored(p, solved)
      missed = !solved
      if (mode !== 'Rated') return
      const before = saved.rating
      keep(score(saved, p, solved, new Date().toLocaleDateString('sv').replaceAll('-', '.')))
      given = changeText(saved.rating - before)
      paint()
    },
    moved(san, right) {
      if (rush.running) return
      if (right) verdict(`${san} is right.`, 'good')
      else verdict(`${san} is not it. Try again.${given && mode === 'Rated' ? ` (${given})` : ''}`, 'bad')
      hint.disabled = reveal.disabled = right
    },
    done(p, shown) {
      if (!shown) void trained().catch(() => {}) // a day missed in the count is no reason to stop
      if (rush.running) return
      if (!shown) void did({ puzzle: p.id, themes: p.themes }).then((plan) => {
        if (closed || !plan?.solved.includes(p.id) || onBoard !== p.id) return
        el('about').textContent += `. ${plan.solved.length} of ${GOAL} for this week’s plan.`
      }, (error) => closed || (el('about').textContent += `. Could not save your plan: ${error}`))
      if (mode === 'Daily' && !shown) keep(solveDaily(saved, dealt))
      paint()
      const elo = mode === 'Rated' && given ? ` ${given}` : ''
      if (shown) verdict(`That was the answer.${elo}`)
      else verdict(missed ? `Solved, with help or a second try.${elo}` : `Solved!${elo}`, 'good')
      el('about').textContent = [`Rated ${p.rating}.`, p.themes.map(themeName).join(', ')].join(' ')
      hint.disabled = reveal.disabled = true
      el('tools').hidden = true // they do nothing now
      again.hidden = !(mode === 'Daily' && shown)
      next.hidden = false
      ;(again.hidden ? next : again).focus()
    },
  })

  const rush = createRush(el, solver, { all: () => all, best: () => saved.rush ?? {}, keep: (rush) => keep({ ...saved, rush }) })

  function deal() {
    rush.stop()
    el('results').replaceChildren()
    el('race').hidden = true
    el('tools').hidden = mode === 'Rush'
    el('lengths').hidden = mode !== 'Rush'
    next.textContent = mode === 'Rush' ? 'Start' : mode === 'Daily' ? 'More puzzles' : 'Next puzzle'
    given = onBoard = undefined
    missed = false
    verdict('')
    next.hidden = again.hidden = true
    hint.disabled = reveal.disabled = true
    themes.hidden = mode !== 'Themes'
    paint()
    if (mode === 'Rush') return rush.show()
    const had = new Set(saved.tries.map((t) => t.id))
    let p: Puzzle | undefined
    if (mode === 'Daily') p = daily(all, (dealt = today()))
    else if (mode === 'Themes') {
      p = choose(all, saved.rating, new Set([...had, ...seen]), themes.value)
      if (p) seen.add(p.id)
    } else {
      p = all.find((q) => q.id === saved.current) ?? choose(all, saved.rating, had)
      if (p && p.id !== saved.current) keep({ ...saved, current: p.id })
    }
    if (!p) return void (el('ask').textContent = 'You have done every one of these.')
    el('ask').textContent = 'Watch the last move…'
    // The theme would give it away, except where you chose it.
    el('about').textContent = mode === 'Daily' ? `Today's puzzle, rated ${p.rating}.` : mode === 'Rated' ? 'Find the best move. A wrong move, a hint or the answer counts as a miss.' : 'Find the best move.'
    onBoard = p.id
    solver.load(p)
  }

  hint.addEventListener('click', () => {
    solver.hint()
    verdict(`Move this piece.${given && mode === 'Rated' ? ` (${given})` : ''}`)
  })
  reveal.addEventListener('click', () => {
    hint.disabled = reveal.disabled = true
    solver.show()
  })
  again.addEventListener('click', deal)
  next.addEventListener('click', () => {
    if (mode === 'Rush') rush.start()
    else if (mode === 'Daily') root.querySelector<HTMLInputElement>('[name=puzzles][value=Rated]')!.click() // there is only one a day
    else deal()
  })
  for (const box of root.querySelectorAll<HTMLInputElement>('[name=length]')) {
    box.checked = box.value === (getPref('rush') ?? '3 min')
    box.addEventListener('change', () => {
      setPref('rush', box.value)
      deal()
    })
  }
  themes.addEventListener('change', () => {
    setPref('puzzle-theme', themes.value)
    deal()
  })
  for (const box of root.querySelectorAll<HTMLInputElement>('[name=puzzles]')) {
    box.checked = box.value === mode
    box.disabled = true // until the puzzles are here
    box.addEventListener('change', () => {
      mode = box.value as Mode
      setPref('puzzles', mode)
      deal()
    })
  }

  hint.disabled = reveal.disabled = true
  el('ask').textContent = 'Loading puzzles…'
  Promise.all([allPuzzles(), readPuzzles()]).then(
    ([puzzles, found]) => {
      if (closed) return
      all = puzzles
      saved = found ?? FRESH
      for (const [title, list] of themeGroups([...new Set(all.flatMap((p) => p.themes))])) {
        const group = document.createElement('optgroup')
        group.label = title
        group.append(...list.map((t) => new Option(themeName(t), t)))
        themes.append(group)
      }
      themes.value = getPref('puzzle-theme') ?? 'fork'
      if (themes.selectedIndex < 0) themes.value = 'fork'
      root.querySelectorAll<HTMLInputElement>('[name=puzzles]').forEach((box) => (box.disabled = false))
      deal()
    },
    (error) => closed || (el('ask').textContent = `Could not load the puzzles: ${error instanceof Error ? error.message : error}`),
  )

  return () => {
    closed = true
    rush.stop()
    solver.close()
  }
}

/** Your puzzle Elo on the Stats screen. */
export function renderPuzzleStats(place: HTMLElement, saved?: Saved) {
  if (!saved?.tries.length) return
  const section = document.createElement('section')
  section.className = 'rated'
  // Numbers and our own words only, so safe as HTML.
  section.innerHTML = `<h3>Puzzle Elo: <b>${Number(saved.rating)}</b></h3>
    <p class="quiet">${saved.tries.filter((t) => t.score).length} of ${saved.tries.length} solved. Highest: ${Math.max(...saved.tries.map((t) => Number(t.rating)))}.</p>
    ${chart(saved.tries.slice(-200), 'Your puzzle Elo after each puzzle')}`
  place.append(section)
}
