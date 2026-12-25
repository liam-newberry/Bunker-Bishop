// This week's plan, on the Today screen. Our own words and numbers only, so safe as HTML.
import { THEMES, TIPS } from '../improve/lessons'
import { drawing, TICK } from '../today/view'
import { themeName } from '../puzzles/puzzles'
import { drillOf, GOAL, lessonOf, NEEDED, type Plan } from './plan'

const ICON = {
  lesson: 'M3 9l9-4 9 4-9 4zM7 11v5c3 2 7 2 10 0v-5M21 9v6',
  puzzles: 'M9 5a2.5 2.5 0 015 0h5v5a2.5 2.5 0 010 5v5H5v-5a2.5 2.5 0 000-5V5z',
  drill: 'M12 3v4M10 5h4M12 7c-4 0-6 3-4 7l1 3h6l1-3c2-4 0-7-4-7zM7 20h10',
}
export type Step = keyof typeof ICON

/** Goes under the day's tasks. `checked` is how many games were looked at, for when there is no plan yet. */
export function renderPlan(page: HTMLElement, plan: Plan | undefined, checked: number, open: (step: Step) => void) {
  if (!plan && checked >= NEEDED) return // no mistakes to work on
  const section = document.createElement('section')
  section.className = 'plan'
  section.innerHTML = plan
    ? (() => {
        const [lesson, drill] = [lessonOf(plan)!, drillOf(plan)!]
        const solved = plan.solved.length
        const steps: { id: Step; name: string; about: string; button: string; done: boolean }[] = [
          { id: 'lesson', name: `Lesson: ${lesson.name}`, about: lesson.about, button: plan.lessonDone ? 'See it again' : 'Learn', done: !!plan.lessonDone },
          { id: 'puzzles', name: `${GOAL} puzzles: ${themeName(plan.puzzles)}`, about: `${solved} of ${GOAL} solved.`, button: solved >= GOAL ? 'More puzzles' : solved ? 'Carry on' : 'Start', done: solved >= GOAL },
          { id: 'drill', name: `Endgame: ${drill.name}`, about: `Play it out and ${drill.goal === 'win' ? 'win' : 'hold the draw'} without help.`, button: plan.drillDone ? 'Play again' : 'Play', done: !!plan.drillDone },
        ]
        const times = `${plan.count} ${plan.count === 1 ? 'time' : 'times'}`
        return `<h3>Your plan this week</h3>
          <p>Work on this: <b>${THEMES[plan.theme].toLowerCase()}</b>. Seen ${times} in your last ${plan.games} checked games. ${TIPS[plan.theme]}</p>
          <ul class="tasks">${steps
            .map((s) => `<li${s.done ? ' class="done"' : ''}><span class="mark">${drawing(s.done ? TICK : ICON[s.id])}</span><div><b>${s.name}</b><p>${s.about}</p></div><button data-step="${s.id}">${s.button}</button></li>`)
            .join('')}</ul>
          ${steps.every((s) => s.done) ? '<p class="quiet">All done. A new plan comes on Monday.</p>' : ''}`
      })()
    : `<h3>Your plan this week</h3><p class="quiet">Check ${NEEDED} of your games on the Improve screen, and a plan made from your own mistakes appears here.${checked ? ` ${checked} checked so far.` : ''}</p>`
  section.addEventListener('click', (event) => {
    const step = (event.target as HTMLElement).dataset.step
    if (step) open(step as Step)
  })
  page.querySelector('.tasks')!.after(section)
}
