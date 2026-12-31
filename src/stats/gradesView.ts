// The grades part of the Stats screen. Our own icons, words and numbers only, so safe as HTML.
import { icon } from '../review/icons'
import type { Entry } from './breakdown'
import { ENOUGH, usualGrades, type Part } from './grades'
import { SPAN } from './progress'
import './grades.css'

/** What to do about a weak part: a screen of the app, and what its button says. */
const HELP: Record<string, [screen: string, button: string]> = {
  Openings: ['openings', 'Learn openings'],
  Middlegame: ['puzzles', 'Do puzzles'],
  Endgame: ['endgames', 'Practice endgames'],
  Tactics: ['puzzles', 'Do puzzles'],
  Blunders: ['improve', 'Fix your mistakes'],
  Conversion: ['endgames', 'Practice winning endgames'],
  Clock: ['play', 'Play a longer game'],
}
const TREND = { up: 'Getting better', down: 'Getting worse', same: 'Steady' }

const row = ({ label, latest, count, usual, trend }: Part) => {
  const left = ENOUGH - count
  return `<tr><th>${label}</th>
    <td>${usual ? `<span class="usual">${icon(usual)} ${usual}</span>` : `<span class="quiet">${left} more ${left === 1 ? 'game' : 'games'}</span>`}</td>
    <td role="img" aria-label="${latest.join(', ')}"><span class="latest">${latest.map(icon).join('')}</span></td>
    <td>${trend ? `<span class="${trend}">${TREND[trend]}</span>` : '<span class="quiet">Too early</span>'}</td></tr>`
}

/** Nothing until a game has been graded. */
export function gradesHtml(entries: Entry[]): string {
  const { parts, weakest } = usualGrades(entries)
  if (!parts.length) return ''
  const help = weakest && HELP[weakest]
  return `<section class="usual-grades">
    <h3>Your grades</h3>
    ${help ? `<p class="weakest"><span>Your lowest lately: <b>${weakest}</b></span><button data-goto="${help[0]}">${help[1]}</button></p>` : ''}
    <table><tr><th></th><th>Usually</th><th>Last ${SPAN}, newest on the right</th><th>Trend</th></tr>${parts.map(row).join('')}</table>
    <p class="quiet">The trend compares your last ${SPAN} grades with the ${SPAN} before.</p>
  </section>`
}
