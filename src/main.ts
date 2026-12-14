import { createBot } from './bot/bot'
import { mountGame } from './game/view'
import { exportGame, listGames, openGame, saveGame } from './library'
import { mountReview } from './review/view'
import type { GameRecord, ThinkTime } from './types'
import './main.css'

// Stand-in until T6: a short pause that shrinks as the clock runs down.
const thinkTime: ThinkTime = ({ clockMs }) => Math.min(500 + Math.random() * 2500, clockMs / 30)

const app = document.getElementById('app')!
app.innerHTML = `
  <nav>
    <button data-id="play">Play</button>
    <button data-id="saved">Saved games</button>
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
let saving: Promise<void> = Promise.resolve()

const say = (text: string) => (el('message').textContent = text)

/** Runs a file action and shows what went wrong. */
const attempt = (what: string, action: () => Promise<unknown>) => {
  say('')
  action().catch((error) => say(`${what}: ${error instanceof Error ? error.message : error}`))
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

async function saved() {
  show('other')
  mark('saved')
  const here = screen
  const opener = document.createElement('button')
  opener.textContent = 'Open a PGN file…'
  opener.addEventListener('click', () =>
    attempt('Could not open', async () => {
      const game = await openGame()
      if (game && here === screen) review(game)
    }),
  )
  const list = document.createElement('ul')
  other.append(opener, list) // the opener works even if listing fails
  await saving.catch(() => {}) // its error is already shown
  const games = await listGames()
  if (here !== screen) return // the user moved on while the files loaded
  for (const entry of games) {
    const item = document.createElement('li')
    if (entry.game) {
      const { white, black, result, date, moves } = entry.game
      const turns = Math.ceil(moves.length / 2)
      const button = document.createElement('button')
      // textContent, never HTML: these names come from files.
      button.textContent = `${date}: ${white} vs ${black}, ${result}, ${turns} ${turns === 1 ? 'move' : 'moves'}`
      button.addEventListener('click', () => review(entry.game))
      item.append(button)
    } else item.textContent = `${entry.name}: ${entry.error}`
    list.append(item)
  }
  if (!games.length) list.textContent = 'No saved games yet.'
}

mountGame(el('game'), {
  bot: createBot(),
  thinkTime,
  onGameEnd(game) {
    lastGame = game
    el('last').hidden = false
    attempt('Could not save the game', () => (saving = saveGame(game)))
  },
})
mark('play')
el('play').addEventListener('click', () => (say(''), show('game')))
el('saved').addEventListener('click', () => attempt('Could not list games', saved))
el('last').addEventListener('click', () => lastGame && review(lastGame))
