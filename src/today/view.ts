// The Today screen: what to do now, your streak, and the week so far. Our own words and numbers only, so safe as HTML.
import type { Try } from '../puzzles/puzzles'
import { outcome } from '../saved'
import { calendar, dayOf, longest, streak, tasks, type Found, type Task } from './today'
import './today.css'

const ICON: Record<Task['id'], string> = {
  play: 'M7 5l12 7-12 7z',
  daily: 'M9 5a2.5 2.5 0 015 0h5v5a2.5 2.5 0 010 5v5H5v-5a2.5 2.5 0 000-5V5z',
  improve: 'M12 3v3M12 18v3M3 12h3M18 12h3M12 8a4 4 0 100 8 4 4 0 000-8z',
  openings: 'M12 6c-2-2-5-2-8-1v13c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1zM12 6v13',
}
export const TICK = 'M5 12.5l4.5 4.5L19 7.5'
export const drawing = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`

export function renderToday(root: HTMLElement, found: Found & { days: Set<number>; tries: Try[] }, day: number, open: (id: Task['id']) => void) {
  const list = tasks(found, day)
  const now = streak(found.days, day)
  const best = longest(found.days)
  const date = new Date(day * 86_400_000)
  const heading = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
  const monday = day - ((day + 3) % 7)
  const inWeek = (written: string) => (dayOf(written) ?? 0) >= monday && dayOf(written)! <= day
  const games = found.games.filter((g) => inWeek(g.date))
  const tries = found.tries.filter((t) => inWeek(t.date))
  const tile = (label: string, value: number) => `<div class="tile"><b>${value}</b>${label}</div>`
  const cell = (d: ReturnType<typeof calendar>[number]) => {
    const name = new Date(d.day * 86_400_000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    return `<i class="${[d.done && 'done', d.today && 'now', d.later && 'later'].filter(Boolean).join(' ')}" title="${name}${d.done ? ': done' : ''}">${new Date(d.day * 86_400_000).getUTCDate()}</i>`
  }
  root.innerHTML = `
    <div class="page today">
      <div><h2>Today</h2><p class="quiet">${heading}</p></div>
      <section class="streak">
        <div><b>${now}</b><span>${now === 1 ? 'day' : 'days'} in a row</span>
          <p>${found.days.has(day) ? 'Done for today. Come back tomorrow.' : now ? 'Do any one of these to keep it going.' : 'Do any one of these to start a streak.'}</p>
          <small>Longest: ${best} ${best === 1 ? 'day' : 'days'}</small></div>
        <div class="month" role="img" aria-label="${calendar(found.days, day).filter((d) => d.done).length} active days in the last five weeks">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<em>${d}</em>`).join('')}${calendar(found.days, day).map(cell).join('')}</div>
      </section>
      <ul class="tasks">${list
        .map((t) => `<li${t.done ? ' class="done"' : ''}><span class="mark">${drawing(t.done ? TICK : ICON[t.id])}</span><div><b>${t.name}</b><p></p></div><button data-task="${t.id}">${t.button}</button></li>`)
        .join('')}</ul>
      <h3>This week</h3>
      <div class="tiles week">${tile('Games', games.length)}${tile('Won', games.filter((g) => outcome(g) === 'win').length)}${tile('Rated puzzles', tries.length)}${tile('Solved', tries.filter((t) => t.score).length)}</div>
    </div>`
  root.querySelectorAll('.tasks p').forEach((p, i) => (p.textContent = list[i].about))
  // The first thing left to do stands out.
  root.querySelector('.tasks li:not(.done) button')?.classList.add('primary')
  root.querySelector('.tasks')!.addEventListener('click', (event) => {
    const id = (event.target as HTMLElement).dataset.task
    if (id) open(id as Task['id'])
  })
}
