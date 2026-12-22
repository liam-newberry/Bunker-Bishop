// The lower half of the Stats screen: habits, and tables with a bar for each row.
import { byClock, byColor, byOpening, form, score, streaks, type Entry, type Row } from './breakdown'
import './breakdown.css'

/** Text only, never HTML: opening names are read back from a file. */
function node(tag: string, text = '', className = '') {
  const made = document.createElement(tag)
  made.textContent = text
  if (className) made.className = className
  return made
}

function table(title: string, rows: Row[]) {
  const section = node('section', '', 'split')
  section.append(node('h3', title))
  const list = document.createElement('table')
  const head = node('tr')
  head.append(...['', 'Won, drawn, lost', 'Games', 'Score', 'Accuracy'].map((t) => node('th', t)))
  list.append(head)
  for (const row of rows) {
    const line = node('tr')
    const bar = node('div', '', 'wdl')
    bar.setAttribute('role', 'img')
    bar.setAttribute('aria-label', `${row.win} won, ${row.draw} drawn, ${row.loss} lost`)
    for (const kind of ['win', 'draw', 'loss'] as const) {
      if (!row[kind]) continue
      const part = node('span', String(row[kind]), kind)
      part.style.flexGrow = String(row[kind])
      bar.append(part)
    }
    const cell = node('td')
    cell.append(bar)
    line.append(node('th', row.name), cell, node('td', String(row.games)), node('td', `${score(row)}%`), node('td', row.accuracy === undefined ? '–' : `${row.accuracy.toFixed(1)}%`))
    list.append(line)
  }
  section.append(list)
  return section
}

export function renderBreakdown(root: HTMLElement, entries: Entry[]) {
  const { current, best } = streaks(entries)
  const { now, before, games } = form(entries)
  const tiles = node('div', '', 'tiles habits')
  const tile = (value: string, label: string) => {
    const box = node('div', '', 'tile')
    box.append(node('b', value), label)
    tiles.append(box)
  }
  if (now !== undefined) {
    const change = before === undefined ? 0 : Math.round((now - before) * 10) / 10
    const trend = before === undefined ? '' : change === 0 ? ', same as the ten before' : `, ${change > 0 ? 'up' : 'down'} ${Math.abs(change).toFixed(1)} from the ten before`
    tile(`${now.toFixed(1)}%`, `Accuracy, last ${games === 1 ? 'game' : `${games} games`}${trend}`)
  }
  tile(String(current), 'Wins in a row now')
  tile(String(best), 'Longest winning streak')
  root.append(tiles, table('By color', byColor(entries)), table('By clock', byClock(entries)))
  const openings = byOpening(entries)
  if (openings.length) root.append(table('Your openings', openings))
  root.append(node('p', 'Score counts a draw as half a win. Accuracy and openings come from reviewed games.', 'quiet'))
}
