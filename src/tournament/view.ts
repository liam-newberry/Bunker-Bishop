// The Tournaments screen: enter one, your next game, the table or the bracket, and past results.
// Names, numbers and dates are our own; what comes from the saved file goes in as text.
import { face, FACES } from '../characters/faces'
import { characterNamed } from '../characters/characters'
import { shortDate } from '../dates'
import { TIME_CONTROLS } from '../game/controls'
import { getPref, setPref } from '../prefs'
import { timeLabel } from '../saved'
import type { TimeControl } from '../types'
import { KINDS, over, placeName, result, roundOf, table, YOU, yourMatch, type Event, type Kind, type Match, type Saved } from './tournament'
import './tournament.css'

export interface Actions {
  begin: (kind: Kind, control: TimeControl) => void
  play: () => void
  quit: () => void
}

const USUAL = ['3+2', '5+0', '10+0', '15+10'] // the rest are behind More
const CUP = 'M8 4h8v5a4 4 0 01-8 0zM8 5H4c0 4 2 5 4 5M16 5h4c0 4-2 5-4 5M12 13v4M8 20h8M10 17h4'
const medal = (place: number) => `<span class="medal place-${Math.min(place, 4)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CUP}"/></svg></span>`
const known = (name: string) => name === YOU || name in FACES
const picture = (name: string) => (name === YOU ? '<span class="pic you">Y</span>' : known(name) ? `<span class="pic">${face(name)}</span>` : '<span class="pic you">?</span>')
const label = (name: string) => (known(name) ? name : '?')
const written = (score: number | undefined) => (score === undefined ? '' : score === 0.5 ? '½' : String(score))
const ROUND: Record<number, string> = { 4: 'Quarter-finals', 2: 'Semi-finals', 1: 'Final' }

function line(m: Match) {
  const side = (name: string, score?: number) => `<span class="${score === 1 ? 'won' : ''}${name === YOU ? ' me' : ''}">${picture(name)}${label(name)}<b>${written(score)}</b></span>`
  return `<li class="tie">${side(m.white, m.score)}${side(m.black, m.score === undefined ? undefined : 1 - m.score)}</li>`
}

function standings(event: Event) {
  return `<table class="standings"><tr><th></th><th>Player</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>Points</th></tr>${table(event)
    .map((r) => `<tr${r.name === YOU ? ' class="me"' : ''}><td>${r.place}</td><th>${picture(r.name)}${label(r.name)} <small>${Math.round(r.elo)}</small></th><td>${r.played}</td><td>${r.won}</td><td>${r.drawn}</td><td>${r.lost}</td><td><b>${written(r.points % 1 ? undefined : r.points) || `${Math.floor(r.points) || ''}½`}</b></td></tr>`)
    .join('')}</table>`
}

const bracket = (event: Event) =>
  `<div class="bracket">${[4, 2, 1]
    .map((size, i) => `<div><h4>${ROUND[size]}</h4><ul>${event.rounds[i]?.map(line).join('') ?? '<li class="tie empty"></li>'.repeat(size)}</ul></div>`)
    .join('')}</div>`

function next(event: Event, waiting: boolean) {
  const match = yourMatch(event)!
  const rival = match.white === YOU ? match.black : match.white
  const at = roundOf(event)
  const round = event.kind === 'Cup' ? ROUND[event.rounds[at].length] : `Round ${at + 1} of ${event.rounds.length}`
  const about = characterNamed(rival)
  return `<section class="next">${picture(rival)}<div><small>${round}</small><b>You play ${label(rival)}, with ${match.white === YOU ? 'White' : 'Black'}</b><p>${about ? `${about.elo} · ${about.about}` : ''}</p></div><button class="primary" data-id="go">${waiting ? 'Carry on' : 'Play'}</button></section>`
}

function ending(event: Event) {
  const { place, of, winner } = result(event)
  const said = place === 1 ? 'You won!' : event.kind === 'Cup' ? (place === 2 ? 'You lost the final' : `Out in the ${ROUND[place - 1].toLowerCase()}`) : `You came ${placeName(place)} of ${of}`
  return `<section class="next end">${medal(place)}<div><small>${event.kind}</small><b>${said}</b><p>${place === 1 ? 'The cup goes on your shelf.' : `${label(winner)} took it this time.`}</p></div><button class="primary" data-id="again">New tournament</button></section>`
}

const chip = (name: string, value: string, on: boolean, more = '') => `<label><input type="radio" name="${name}" value="${value}"${on ? ' checked' : ''} /><span>${more || value}</span></label>`

/** The clocks to pick from: the usual four, or `all` of them. */
const times = (picked: string, all: boolean) =>
  `<fieldset class="chips times"><legend>Time</legend>${(all ? Object.keys(TIME_CONTROLS) : USUAL).map((t) => chip('time', t, t === picked)).join('')}${all ? '' : '<button type="button" data-id="more-times">More</button>'}</fieldset>`

function entry() {
  const kind = getPref('cup-kind') ?? 'League'
  const time = getPref('cup-time') ?? '5+0'
  return `
    <form data-id="enter">
      <fieldset class="chips kinds"><legend>Kind</legend>${Object.entries(KINDS).map(([k, { about }]) => chip('kind', k, k === kind, `<b>${k}</b><small>${about}</small>`)).join('')}</fieldset>
      ${times(time, !USUAL.includes(time))}
      <p class="quiet">You meet the bots closest to your level. Play the games whenever you like; the bots play theirs meanwhile.</p>
      <button class="primary">Start</button>
    </form>`
}

export function renderTournament(root: HTMLElement, { event, past }: Saved, waiting: boolean, actions: Actions) {
  const shelf = past.filter((p) => p.place === 1).length
  root.innerHTML = `
    <div class="page tournament">
      <div><h2>Tournaments</h2><p class="quiet" data-id="about"></p></div>
      ${!event ? entry() : `${over(event) ? ending(event) : next(event, waiting)}${event.kind === 'Cup' ? bracket(event) : standings(event)}`}
      ${event && !over(event) ? '<button class="leave" data-id="leave">Leave this tournament</button>' : ''}
      ${past.length ? `<h3>Your results</h3><ul class="past">${past.map((p) => `<li>${medal(p.place)}<b>${p.place === 1 ? 'Won' : placeName(p.place)}</b><span>${p.kind}, ${p.of} players</span><small></small></li>`).join('')}</ul>` : ''}
    </div>`
  root.querySelector('[data-id=about]')!.textContent = event ? `${event.kind}, ${timeLabel(event.control)}` : shelf ? `${shelf} won so far.` : 'Play the bots for a cup.'
  root.querySelectorAll('.past small').forEach((small, i) => (small.textContent = shortDate(past[i].date)))
  const on = (id: string, action: () => void) => root.querySelector(`[data-id="${id}"]`)?.addEventListener('click', action)
  on('go', actions.play)
  on('leave', actions.quit)
  on('again', actions.quit)
  on('more-times', () => {
    const picked = root.querySelector<HTMLInputElement>('[name=time]:checked')!.value
    root.querySelector('.times')!.outerHTML = times(picked, true)
    root.querySelector<HTMLInputElement>('[name=time]:checked')!.focus()
  })
  root.querySelector('form')?.addEventListener('submit', (submitted) => {
    submitted.preventDefault()
    const data = new FormData(submitted.target as HTMLFormElement)
    root.querySelector<HTMLButtonElement>('form .primary')!.disabled = true // once is enough
    const [kind, time] = [String(data.get('kind')) as Kind, String(data.get('time'))]
    setPref('cup-kind', kind)
    setPref('cup-time', time)
    actions.begin(kind, TIME_CONTROLS[time])
  })
}
