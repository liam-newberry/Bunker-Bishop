// This week's plan, on the Today screen. Our own words and numbers only, so safe as HTML.
import { THEMES } from '../improve/lessons'
import { drawing, TICK } from '../today/view'
import { themeName } from '../puzzles/puzzles'
import { drillOf, GOAL, left, lessonOf, NEEDED, type Plan, type Step } from './plan'

const ICON: Record<Step, string> = {
  lesson: 'M3 9l9-4 9 4-9 4zM7 11v5c3 2 7 2 10 0v-5M21 9v6',
  puzzles: 'M9 5a2.5 2.5 0 015 0h5v5a2.5 2.5 0 010 5v5H5v-5a2.5 2.5 0 000-5V5z',
  drill: 'M12 3v4M10 5h4M12 7c-4 0-6 3-4 7l1 3h6l1-3c2-4 0-7-4-7zM7 20h10',
}

/** The steps of the plan in words. The Improve screen shows the next one too. */
export function steps(plan: Plan) {
  const [lesson, drill, todo] = [lessonOf(plan)!, drillOf(plan), left(plan)]
  const solved = plan.solved.length
  const all: { id: Step; name: string; about: string; button: string; done: boolean }[] = [
    { id: 'lesson', name: `Lesson: ${lesson.name}`, about: lesson.about, button: plan.lessonDone ? 'See it again' : 'Learn', done: false },
    { id: 'puzzles', name: `${GOAL} puzzles: ${themeName(plan.puzzles)}`, about: `${solved} of ${GOAL} solved.`, button: solved >= GOAL ? 'More puzzles' : solved ? 'Carry on' : 'Start', done: false },
  ]
  if (drill) all.push({ id: 'drill', name: `Endgame: ${drill.name}`, about: `Play it out and ${drill.goal === 'win' ? 'win' : 'hold the draw'} without help.`, button: plan.drillDone ? 'Play again' : 'Play', done: false })
  return all.map((step) => ({ ...step, done: !todo.includes(step.id) }))
}

/** Goes above the other things to do today. `checked` is how many games were looked at, for when there is no plan yet.
 *  `more` says there are others to look at. `first` makes its next step the main thing to do. */
export function renderPlan(page: HTMLElement, plan: Plan | undefined, checked: number, more: boolean, first: boolean, open: (step: Step | 'improve') => void) {
  if (!plan && checked >= NEEDED) return // no mistakes to work on
  const section = document.createElement('section')
  section.className = 'plan'
  if (plan) {
    const all = steps(plan)
    const next = all.find((s) => !s.done)
    const row = (s: (typeof all)[number], main = false) => `<li${s.done ? ' class="done"' : ''}><span class="mark">${drawing(s.done ? TICK : ICON[s.id])}</span><div><b>${s.name}</b><p>${s.about}</p></div><button data-step="${s.id}"${main ? ' class="primary"' : ''}>${s.button}</button></li>`
    section.innerHTML = `<h3>Your plan this week</h3>
      <p class="goal"><span>You are working on: <b>${THEMES[plan.theme].toLowerCase()}</b>.</span> <button data-step="improve">See why</button></p>
      ${next ? `<ul class="rows tasks">${row(next, first)}</ul>` : '<p class="quiet">All done. A new plan comes on Monday.</p>'}
      <details><summary>${all.filter((s) => s.done).length} of ${all.length} steps done. See all</summary><ul class="rows tasks">${all.map((s) => row(s)).join('')}</ul></details>`
  } else
    section.innerHTML = `<h3>Your plan this week</h3><p class="quiet">${more ? `<b>${checked} of ${NEEDED} games checked.</b> After ${NEEDED}, a plan made from your own mistakes appears here.` : `Play ${NEEDED - checked}${checked ? ' more' : ''} ${NEEDED - checked === 1 ? 'game' : 'games'} without the coach, and a plan made from your own mistakes appears here.`}</p>${more ? '<button class="check-games" data-step="improve">Check my games</button>' : ''}`
  section.addEventListener('click', (event) => {
    const step = (event.target as HTMLElement).dataset.step
    if (step) open(step as Step | 'improve')
  })
  page.querySelector('.also, .tasks.rest')!.before(section)
}
