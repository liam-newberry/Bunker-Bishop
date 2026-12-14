import { createBot } from './bot/bot'
import { mountGame } from './game/view'
import { exportGame, fileOf, listGames, marked, openGame, saveGame, setMark, settled, type Mark } from './library'
import { createReview } from './review/review'
import { mountReview } from './review/view'
import { thinkTime } from './timing/timing'
import type { GameRecord, ReviewedMove } from './types'
import './main.css'

const app = document.getElementById('app')!
app.innerHTML = `
  <nav>
    <button data-id="play">Play</button>
    <button data-id="saved">Saved games</button>
    <button data-id="import">Import PGN…</button>
    <button data-id="last" hidden>Review last game</button>
    <span data-id="message" role="alert"></span>
  </nav>
  <section data-id="game"></section>
  <section data-id="other" hidden></section>`
const el = (id: string) => app.querySelector<HTMLElement>(`[data-id="${id}"]`)!
const other = el('other')
let leave: (() => void) | undefined
let lastGame: GameRecord | undefined
let screen = 0
let favoritesOnly = false
let brilliantOnly = false

/** Remembers, for the saved-games filter, whether a review found a brilliant move. */
const note = (name: string | undefined, reviewed: ReviewedMove[]) =>
  name && setMark('brilliant', name, reviewed.some((m) => m.cls === 'brilliant'))

// Finished games are reviewed quietly, one at a time, so the filter knows about them.
const background = createReview()
let checking: Promise<unknown> = Promise.resolve()
function check(game: GameRecord) {
  const name = fileOf(game)
  checking = checking
    .then(async () => note(name, await background.review(game, () => {})))
    .catch((error) => say(`Could not check the game: ${error}`))
}

const say = (text: string) => (el('message').textContent = text)

/** Runs a file action and shows what went wrong. */
const attempt = (what: string, action: () => Promise<unknown>) => {
  say('')
  return action().catch((error) => say(`${what}: ${error instanceof Error ? error.message : error}`))
}

/** The game stays mounted (and its clock running) while other screens show. */
function show(view: 'game' | 'other') {
  screen++
  leave?.()
  leave = undefined
  other.replaceChildren()
  el('game').hidden = view !== 'game'
  other.hidden = view === 'game'
  mark(view === 'game' ? 'play' : '')
}

function mark(id: string) {
  for (const button of app.querySelectorAll<HTMLElement>('nav button')) {
    if (button.dataset.id === id) button.setAttribute('aria-current', 'page')
    else button.removeAttribute('aria-current')
  }
}

function review(game: GameRecord, name = fileOf(game)) {
  show('other')
  const bar = document.createElement('p')
  const exporter = document.createElement('button')
  exporter.textContent = 'Export PGN'
  exporter.addEventListener('click', () => attempt('Could not export', () => exportGame(game)))
  bar.append(exporter)
  const body = document.createElement('div')
  other.append(bar, body)
  leave = mountReview(body, game, (reviewed) =>
    attempt('Could not tag the game', async () => note(name, reviewed)),
  )
}

const importPgn = () =>
  attempt('Could not open', async () => {
    const here = screen
    const game = await openGame()
    if (game && here === screen) review(game)
  })

/** For display: an unreadable list shows as empty instead of hiding the games. */
const marks = (mark: Mark) => marked(mark).catch(() => new Set<string>())

async function saved() {
  show('other')
  mark('saved')
  const here = screen
  const filters = document.createElement('p')
  const tick = (label: string, checked: boolean, set: (on: boolean) => void) => {
    const wrap = document.createElement('label')
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.checked = checked
    box.disabled = true // until the list has loaded
    box.addEventListener('change', () =>
      attempt('Could not list games', async () => {
        set(box.checked)
        brilliant = await marks('brilliant') // background checks may have added some
        draw()
      }),
    )
    wrap.append(box, ` ${label} `)
    filters.append(wrap)
  }
  tick('Favorites only', favoritesOnly, (on) => (favoritesOnly = on))
  tick('With brilliant moves', brilliantOnly, (on) => (brilliantOnly = on))
  const list = document.createElement('ul')
  other.append(filters, list)
  await settled()
  const games = await listGames()
  const starred = await marks('favorites')
  let brilliant = await marks('brilliant')
  if (here !== screen) return // the user moved on while the files loaded

  function draw() {
    const shown = games.filter(
      (g) => (!favoritesOnly || starred.has(g.name)) && (!brilliantOnly || brilliant.has(g.name)),
    )
    list.replaceChildren(
      ...shown.map((entry) => {
        const item = document.createElement('li')
        const star = document.createElement('button')
        const paint = () => {
          const on = starred.has(entry.name)
          star.textContent = on ? '★' : '☆'
          star.setAttribute('aria-pressed', String(on))
        }
        star.setAttribute('aria-label', 'Favorite')
        star.addEventListener('click', () =>
          attempt('Could not save the favorite', async () => {
            star.disabled = true // a second click must see the new state
            const on = !starred.has(entry.name)
            await setMark('favorites', entry.name, on)
            if (on) starred.add(entry.name)
            else starred.delete(entry.name)
            if (favoritesOnly) draw()
            else paint()
          }).finally(() => (star.disabled = false)),
        )
        paint()
        item.append(star)
        if (entry.game) {
          const { white, black, result, date, moves } = entry.game
          const turns = Math.ceil(moves.length / 2)
          const button = document.createElement('button')
          // textContent, never HTML: these names come from files.
          button.textContent = `${date}: ${white} vs ${black}, ${result === '*' ? 'unfinished' : result}, ${turns} ${turns === 1 ? 'move' : 'moves'}${brilliant.has(entry.name) ? ' !!' : ''}`
          button.addEventListener('click', () => review(entry.game, entry.name))
          item.append(button)
        } else item.append(`${entry.name}: ${entry.error}`)
        return item
      }),
    )
    if (!shown.length)
      list.textContent = brilliantOnly
        ? 'No brilliant moves found yet. Finished and reviewed games are checked.'
        : favoritesOnly ? 'No favorites yet.' : 'No saved games yet.'
  }
  filters.querySelectorAll('input').forEach((box) => (box.disabled = false))
  draw()
}

const keep = (game: GameRecord) => attempt('Could not save the game', () => saveGame(game))

mountGame(el('game'), {
  bot: createBot(),
  thinkTime,
  onMove: keep,
  onGameEnd(game) {
    lastGame = game
    el('last').hidden = false
    keep(game)
    check(game)
  },
})
mark('play')
el('play').addEventListener('click', () => (say(''), show('game')))
el('import').addEventListener('click', importPgn)
el('saved').addEventListener('click', () => attempt('Could not list games', saved))
el('last').addEventListener('click', () => lastGame && review(lastGame))
