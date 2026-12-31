// The stats, settings and first-time screens. Numbers and fixed text only, so safe as HTML.
import { version } from '../package.json'
import { DEPTHS } from './review/store'
import { copyText } from './clipboard'
import { getPref, setPref } from './prefs'
import type { Ledger } from './rated/rating'
import { record, renderRated } from './rated/view'
import type { Entry } from './stats/breakdown'
import { renderBreakdown } from './stats/breakdownView'
import { lineChart } from './stats/lineChart'
import { mainRating } from './stats/progress'
import { gradesHtml } from './stats/gradesView'
import { progressHtml } from './stats/progressView'
import { history, totals, type Played } from './stats/stats'
import { shortDate } from './dates'
import { ACCENTS, BOARDS, PIECE_SETS, themeCss } from './themes/themes'
import './settings.css'

/** One line: your rating after each game. */
export const chart = (played: Played[], label = 'Your estimated rating after each game', width?: number) =>
  lineChart(
    played.map((p, i) => ({
      value: p.rating,
      tip: `Game ${i + 1}, ${shortDate(p.date).replace(/[<>&]/g, '')}: ${p.rating} (${p.score === 1 ? 'won' : p.score ? 'drew' : 'lost'} against ${p.botElo})`,
    })),
    label,
    { width },
  )

/** For screens with nothing on them yet. */
export const PLAY_BUTTON = '<p><button class="primary" data-go>Play a game</button></p>'

/** Returns the place for more numbers. */
export function renderStats(root: HTMLElement, entries: Entry[], ledger?: Ledger): HTMLElement {
  const played = history(entries.map((e) => e.game))
  const mine = entries.filter((e) => history([e.game]).length)
  const main = mainRating(played, ledger)
  root.innerHTML = `<div class="page"><h2>Your stats</h2>${main ? progressHtml(main, mine) + gradesHtml(mine) : `<p>Finish a game against a bot, without the coach, to see stats.</p>${PLAY_BUTTON}`}</div>`
  const page = root.querySelector<HTMLElement>('.page')!
  if (!main) {
    renderRated(page, ledger)
    return page
  }
  const toggle = document.createElement('button')
  toggle.dataset.id = 'stats-toggle'
  const more = document.createElement('div')
  more.className = 'stats-more'
  const unfold = (on: boolean) => {
    more.hidden = !on
    toggle.textContent = on ? 'Fewer details' : 'More details'
    toggle.setAttribute('aria-expanded', String(on))
  }
  unfold(getPref('stats-details') === 'on')
  toggle.addEventListener('click', () => {
    unfold(!!more.hidden)
    setPref('stats-details', more.hidden ? 'off' : 'on')
  })
  page.append(toggle, more)
  if (played.length) {
    const summary = document.createElement('p')
    summary.className = 'quiet'
    summary.textContent = `${played.length} ${played.length === 1 ? 'game' : 'games'}: ${record(played)}.`
    toggle.before(summary)
  }
  renderRated(more, ledger, main.name)
  if (played.length) {
    renderResults(more, played, main.games !== played)
    renderBreakdown(more, mine)
  }
  return more
}

/** The estimate, and your results against each strength of bot. */
function renderResults(place: HTMLElement, played: Played[], withChart: boolean) {
  const near = (p: Played) => Math.round(p.botElo / 100) * 100 // rated games are played at any number
  const rows = [...new Set(played.map(near))]
    .sort((a, b) => a - b)
    .map((elo) => {
      const t = totals(played.filter((p) => near(p) === elo))
      return `<tr><th>Bot ${elo}</th><td>${t.games}</td><td>${t.wins}</td><td>${t.draws}</td><td>${t.losses}</td></tr>`
    })
    .join('')
  place.insertAdjacentHTML('beforeend', `
    ${withChart ? `<h3>Estimated rating: ${played[played.length - 1].rating}</h3>${chart(played)}` : '<h3>Results by bot</h3>'}
    <p class="quiet">The estimated rating comes from your results against the bot. It is not an official rating.</p>
    <table><tr><th>To the nearest 100</th><th>Games</th><th>Won</th><th>Drew</th><th>Lost</th></tr>${rows}</table>`)
}

/** Each choice in Settings: saved under `key`, shown as a data attribute of <body>. */
export const CHOICES = [
  { key: 'mode', title: 'Appearance', options: ['Dark', 'Light'] },
  { key: 'effects', title: 'Board effects', options: ['On', 'Off'] },
  { key: 'accent', title: 'Button color', options: ACCENTS.map((a) => a.name) },
  { key: 'board', title: 'Board', options: BOARDS.map((b) => b.name) },
  { key: 'pieces', title: 'Pieces', options: PIECE_SETS },
  { key: 'depth', title: 'Review depth', options: Object.keys(DEPTHS) },
]

/** Puts the saved look on the page. */
export function applySettings() {
  for (const { key, options } of CHOICES) {
    const saved = getPref(key)
    document.body.dataset[key] = saved && options.includes(saved) ? saved : options[0]
  }
  document.body.classList.toggle('no-coords', getPref('coords') === 'off')
  if (!document.getElementById('themes')) {
    const style = document.createElement('style')
    style.id = 'themes'
    style.textContent = themeCss()
    document.head.append(style)
  }
}

export function renderSettings(root: HTMLElement) {
  const choice = (key: string) => CHOICES.find((c) => c.key === key)!
  const radio = (key: string, v: string, label: string) => `<label title="${v}"><input type="radio" name="${key}" value="${v}" aria-label="${v}"${v === document.body.dataset[key] ? ' checked' : ''} />${label}</label>`
  const chips = (key: string) => `<fieldset class="chips seg"><legend>${choice(key).title}</legend>${choice(key).options.map((v) => radio(key, v, `<span>${v}</span>`)).join('')}</fieldset>`
  /** Colors only, with the name of the chosen one beside the title. */
  const swatches = (key: string, colors: (name: string) => string) =>
    `<fieldset class="swatches"><legend>${choice(key).title}<b data-name="${key}">${document.body.dataset[key]}</b></legend>${choice(key).options.map((v) => radio(key, v, `<span style="${colors(v)}"></span>`)).join('')}</fieldset>`
  const toggle = (name: string, on: boolean, label: string) => `<label><input type="checkbox" name="${name}"${on ? ' checked' : ''} /> ${label}</label>`
  const board = (name: string) => {
    const { light, dark } = BOARDS.find((b) => b.name === name)!
    return `--sw1:${light};--sw2:${dark}`
  }
  const sample = ['king white', 'queen black', 'rook white', 'bishop black', 'knight white', 'pawn black']
    .map((p) => `<span><piece class="${p}"></piece></span>`)
    .join('')
  root.innerHTML = `
    <div class="page">
      <h2>Settings</h2>
      <div class="settings">
        <div class="column">
          <section class="card">
            <h3>Board</h3>
            <div class="sample cg-wrap">${sample}</div>
            ${swatches('board', board)}
            ${chips('pieces')}
            ${toggle('coords', getPref('coords') !== 'off', 'Letters and numbers')}
            ${toggle('effects', document.body.dataset.effects === 'On', 'Board effects')}
          </section>
        </div>
        <div class="column">
          <section class="card">
            <h3>App</h3>
            ${chips('mode')}
            ${swatches('accent', (name) => `--sw1:${ACCENTS.find((a) => a.name === name)!.color}`)}
          </section>
          <section class="card">
            <h3>Reviews</h3>
            ${chips('depth')}
            <p class="quiet">Deeper reviews judge moves better but take longer.</p>
            ${toggle('ahead', getPref('ahead') !== 'off', 'Review while you play')}
            <p class="quiet">Works quietly during a game, so your review is ready sooner.</p>
          </section>
        </div>
      </div>
      <p><button data-id="guide">Show the first-time guide</button></p>
    </div>`
  root.querySelector('.settings')!.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement
    if (input.type === 'radio') setPref(input.name, input.value)
    else if (input.name === 'effects') setPref('effects', input.checked ? 'On' : 'Off')
    else setPref(input.name, input.checked ? 'on' : 'off')
    applySettings()
    const name = root.querySelector(`[data-name="${input.name}"]`)
    if (name) name.textContent = input.value
    document.dispatchEvent(new Event('settings'))
  })
  root.querySelector('[data-id="guide"]')!.addEventListener('click', showGuide)
}

export function showGuide() {
  const fresh = !getPref('played')
  const guide = document.createElement('dialog')
  guide.className = 'guide'
  guide.innerHTML = `
    <h2>Welcome</h2>
    <ul>
      <li><b>Play</b> a bot as weak or as strong as you like.${fresh ? ' Your first game is an easy one, with no clock and a coach to help.' : ''}</li>
      <li><b>Review</b> each game to see your best and worst moves.</li>
      <li><b>Learn</b> from short lessons, puzzles and your own mistakes.</li>
      <li>It all works offline, and your games stay on this device.</li>
    </ul>
    <form method="dialog">
      <button class="primary" value="${fresh ? 'first' : 'play'}">${fresh ? 'Play my first game' : 'Play a bot'}</button>
      <button value="lessons">New to chess? Start a lesson</button>
      <button value="">Look around</button>
    </form>`
  guide.addEventListener('close', () => {
    setPref('guided', 'yes')
    guide.remove()
    if (guide.returnValue) document.dispatchEvent(new CustomEvent('goto', { detail: guide.returnValue }))
  })
  document.body.append(guide)
  guide.showModal()
}

/** The game as PGN text, to copy or to save as a file. */
/** `noted` is the same game with its review written in, if there is one. */
export function showExport(pgn: string, download: (text: string) => Promise<unknown>, noted?: string) {
  const box = document.createElement('dialog')
  box.className = 'export'
  box.innerHTML = `
    <h2>Export PGN</h2>
    <textarea readonly rows="10" aria-label="PGN text"></textarea>
    <label class="check"${noted ? '' : ' hidden'}><input type="checkbox" /> With review notes</label>
    <div>
      <button class="primary" data-id="copy">Copy</button>
      <button data-id="download">Download</button>
      <button data-id="close">Close</button>
    </div>
    <p role="status"></p>`
  const text = box.querySelector('textarea')!
  text.value = pgn // as a value, never HTML: names can come from a file
  const say = (message: string) => (box.querySelector('p')!.textContent = message)
  const notes = box.querySelector('input')!
  notes.addEventListener('change', () => (say(''), (text.value = (notes.checked && noted) || pgn)))
  box.querySelector('[data-id="copy"]')!.addEventListener('click', () =>
    copyText(text.value).then(
      () => say('Copied.'),
      () => (text.select(), say('Could not copy. The text is selected: press Command-C.')),
    ),
  )
  box.querySelector('[data-id="download"]')!.addEventListener('click', () =>
    download(text.value).then(
      (saved) => say(saved ? 'Saved.' : ''),
      (error) => say(`Could not save: ${error}`),
    ),
  )
  box.querySelector('[data-id="close"]')!.addEventListener('click', () => box.close())
  box.addEventListener('close', () => box.remove())
  document.body.append(box)
  box.showModal()
}

export function renderAbout(root: HTMLElement) {
  // Fixed text of ours, so safe as HTML. The address is not a link: the app opens no websites.
  root.innerHTML = `
    <div class="about">
      <h2>Bunker Bishop</h2>
      <p>Version ${version} (beta)</p>
      <p>Found a bug? Tell us at <code>https://github.com/liam-newberry/Bunker-Bishop/issues</code></p>
      <p>Copyright © 2026 the Bunker Bishop authors. Free software under the GNU General Public License, version 3 or later.</p>
      <p>It comes with ABSOLUTELY NO WARRANTY. You may share and change it under that license.</p>
      <p>Everything runs on this device. The app goes online only to look for updates on GitHub, which you can turn off in Settings, and when you ask for your games from Chess.com or Lichess.</p>
      <p>Source code: <code>https://github.com/liam-newberry/Bunker-Bishop</code></p>
      <p>Bot: Maia-3 by the University of Toronto CSSLab. Review: Stockfish. Board: chessground and chessops by Lichess and Niklas Fiekas. Pieces: Colin M.L. Burnett. Puzzles: Lichess and its players.</p>
      <h3>Licenses</h3>
      <pre data-id="licenses">Loading…</pre>
    </div>`
  const box = root.querySelector('[data-id="licenses"]')!
  fetch('/licenses.txt')
    .then((r) => (r.ok ? r.text() : Promise.reject(r.status)))
    .then((text) => (box.textContent = text))
    .catch((error) => (box.textContent = `Could not load the licenses: ${error}`))
}
