import { createBot } from './bot/bot'
import { mountGame } from './game/view'
import { exportGame, favorites, listGames, openGame, saveGame, setFavorite, settled } from './library'
import { mountReview } from './review/view'
import { thinkTime } from './timing/timing'
import type { GameRecord } from './types'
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

function review(game: GameRecord) {
  show('other')
  const bar = document.createElement('p')
  const exporter = document.createElement('button')
  exporter.textContent = 'Export PGN'
  exporter.addEventListener('click', () => attempt('Could not export', () => exportGame(game)))
  bar.append(exporter)
  const body = document.createElement('div')
  other.append(bar, body)
  leave = mountReview(body, game)
}

const importPgn = () =>
  attempt('Could not open', async () => {
    const here = screen
    const game = await openGame()
    if (game && here === screen) review(game)
  })

async function saved() {
  show('other')
  mark('saved')
  const here = screen
  const filter = document.createElement('label')
  const box = document.createElement('input')
  box.type = 'checkbox'
  box.checked = favoritesOnly
  box.disabled = true // until the list has loaded
  filter.append(box, ' Favorites only')
  const list = document.createElement('ul')
  other.append(filter, list)
  await settled()
  const games = await listGames()
  const starred = await favorites()
  if (here !== screen) return // the user moved on while the files loaded

  function draw() {
    const shown = games.filter((g) => !favoritesOnly || starred.has(g.name))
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
            await setFavorite(entry.name, on)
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
          button.textContent = `${date}: ${white} vs ${black}, ${result === '*' ? 'unfinished' : result}, ${turns} ${turns === 1 ? 'move' : 'moves'}`
          button.addEventListener('click', () => review(entry.game))
          item.append(button)
        } else item.append(`${entry.name}: ${entry.error}`)
        return item
      }),
    )
    if (!shown.length) list.textContent = favoritesOnly ? 'No favorites yet.' : 'No saved games yet.'
  }
  box.addEventListener('change', () => ((favoritesOnly = box.checked), draw()))
  box.disabled = false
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
  },
})
mark('play')
el('play').addEventListener('click', () => (say(''), show('game')))
el('import').addEventListener('click', importPgn)
el('saved').addEventListener('click', () => attempt('Could not list games', saved))
el('last').addEventListener('click', () => lastGame && review(lastGame))
