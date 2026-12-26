import { ask } from '@tauri-apps/plugin-dialog'
import { awards, type Finished } from './awards/awards'
import { announce, fresh, renderAwards } from './awards/view'
import { stars } from './characters/stars'
import { createBot } from './bot/bot'
import { splitGames } from './import/split'
import { mountPicker } from './import/view'
import { fromPgn, toPgn } from './pgn/pgn'
import { mountGame } from './game/view'
import { adopt, deleteGame, exportGame, fileOf, flush, keepRatings, keepReview, listGames, marked, newestGame, openGame, readGame, savedRatings, savedReview, saveGame, setMark, setSummary, settled, summaries, type Mark } from './library'
import { afterGames } from './afterGames'
import { finishUp, onClosing } from './closing'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { getPref, setPref } from './prefs'
import { version } from '../package.json'
import { ANY, pick } from './filters/filters'
import { filter, filterMenus } from './filters/view'
import { botOf, mySide, outcome, recent, summarise, timeLabel } from './saved'
import { PLAY_BUTTON, applySettings, renderSettings, renderStats, showExport, showGuide } from './screens'
import { playMove, setVolume, volume } from './sound'
import { mountMatch } from './game/match'
import { history } from './stats/stats'
import { createStockfish } from './review/engine'
import { annotatedPgn } from './review/annotate'
import type { Scale } from './review/rating'
import { icon } from './review/icons'
import { mountOnline } from './online/view'
import { mountImprove } from './improve/view'
import { createReview } from './review/review'
import { DEPTHS } from './review/store'
import { createRated } from './rated/rated'
import { readLedger, writeLedger } from './rated/store'
import { due, puzzles, today } from './practice/puzzles'
import { readProgress } from './practice/store'
import { known } from './improve/lessons'
import { restudy, sources } from './improve/study'
import { readBook } from './improve/store'
import { LINES, state as lineState } from './openings/lines'
import { ownFile, ownLines } from './openings/own'
import { backfill, endedOn, readDays, readEnds, trained } from './today/store'
import { renderToday } from './today/view'
import { confetti } from './effects/effects'
import { createKeeper } from './tournament/keeper'
import { isSaved, over as eventOver, YOU, yourMatch, type Saved as Tournaments } from './tournament/tournament'
import { renderTournament } from './tournament/view'
import { jsonFile } from './jsonFile'
import { endgamesFile, mountEndgames } from './endgames/view'
import { lessonsFile, mountLessons } from './lessons/view'
import { make } from './plan/plan'
import { weekPlan } from './plan/store'
import { renderPlan } from './plan/view'
import { mountOpenings, openingsFile } from './openings/view'
import { mountPuzzles, renderPuzzleStats } from './puzzles/view'
import { readPuzzles } from './puzzles/store'
import { mountReview } from './review/view'
import { thinkTime } from './timing/timing'
import type { GameRecord, ReviewedMove } from './types'
import './main.css'
import { android, installAndroid } from './android'
import { installMenu } from './menu'
import { createMine } from './explore/mine'
import { mountExplore } from './explore/view'
import { mountVision } from './vision/view'
import './phone.css'
import { finishRestore, mountBackup } from './backup/view'

await finishRestore()

const app = document.getElementById('app')!
// Our own line icons for the sidebar.
const glyph = (d: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`

app.innerHTML = `
  <aside>
    <div class="brand">${glyph('M6 21h12M8 18h8M9 18c-4-4-2-9 3-13 5 4 7 9 3 13M12 5V3M10.5 12.5l3-3')} <span>Bunker Bishop<small>Offline chess</small></span></div>
    <nav>
      <button data-id="today">${glyph('M5 5h14v15H5zM5 10h14M9 3v4M15 3v4M9 15l2 2 4-4')} Today</button>
      <button data-id="play">${glyph('M7 5l12 7-12 7z')} Play</button>
      <button data-id="tournaments">${glyph('M4 4v5h6V4M4 15v5h6v-5M10 6.5h4v11h-4M14 12h6')} Tournaments</button>
      <button data-id="puzzles">${glyph('M9 5a2.5 2.5 0 015 0h5v5a2.5 2.5 0 010 5v5H5v-5a2.5 2.5 0 000-5V5z')} Puzzles</button>
      <button data-id="lessons">${glyph('M3 9l9-4 9 4-9 4zM7 11v5c3 2 7 2 10 0v-5M21 9v6')} Lessons</button>
      <button data-id="openings">${glyph('M12 6c-2-2-5-2-8-1v13c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1zM12 6v13')} Openings</button>
      <button data-id="endgames">${glyph('M12 3v4M10 5h4M12 7c-4 0-6 3-4 7l1 3h6l1-3c2-4 0-7-4-7zM7 20h10')} Endgames</button>
      <button data-id="vision">${glyph('M2 12c5-8 15-8 20 0-5 8-15 8-20 0zM12 9a3 3 0 100 6 3 3 0 000-6z')} Board vision</button>
      <button data-id="saved">${glyph('M6 4h12v16l-6-4-6 4z')} Saved games</button>
      <button data-id="online">${glyph('M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18')} Online games</button>
      <button data-id="improve">${glyph('M12 3v3M12 18v3M3 12h3M18 12h3M12 8a4 4 0 100 8 4 4 0 000-8z')} Improve</button>
      <button data-id="explore">${glyph('M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5M11 8v6M8 11h6')} Analysis</button>
      <button data-id="last" hidden>${glyph('M4 20V11M12 20V4M20 20v-6')} Last game</button>
      <button data-id="stats">${glyph('M4 19h16M6 15l4-5 3 3 5-7')} Stats</button>
      <button data-id="awards">${glyph('M8 4h8v5a4 4 0 01-8 0zM8 5H4c0 4 2 5 4 5M16 5h4c0 4-2 5-4 5M12 13v4M8 20h8M10 17h4')} Awards</button>
      <button data-id="settings">${glyph('M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4')} Settings</button>
      <button data-id="about">${glyph('M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v6M12 7.5v.5')} About</button>
      <button data-id="more" aria-expanded="false">${glyph('M4 7h16M4 12h16M4 17h16')} More</button>
    </nav>
    <label class="volume">Sound <input data-id="volume" type="range" min="0" max="1" step="0.05" /></label>
    <span data-id="message" role="alert"></span>
  </aside>
  <div class="screen">
    <section data-id="game"></section>
    <section data-id="other" hidden></section>
  </div>`
const el = (id: string) => app.querySelector<HTMLElement>(`[data-id="${id}"]`)!
const other = el('other')
// On a phone the menu is a bar at the bottom. More opens the rest of it; choosing anything, or tapping beside it, closes it.
document.addEventListener('click', (event) => {
  const [aside, target] = [app.querySelector('aside')!, event.target as Element]
  if (!target.closest('nav button') && aside.contains(target)) return // the sound slider
  const open = !!target.closest('[data-id="more"]') && !aside.classList.contains('open')
  aside.classList.toggle('open', open)
  el('more').setAttribute('aria-expanded', String(open))
  // These change the board, which is further up the page there.
  if (matchMedia('(max-width: 1000px)').matches && target.closest('.opening-card, [data-id="start"], .report .tools button:not([data-id^="copy"], [data-id="boards"])')) app.querySelector('.screen')!.scrollTo(0, 0)
})
let leave: (() => void) | undefined
let lastGame: GameRecord | undefined
let screen = 0
let favoritesOnly = false
let brilliantOnly = false

/** Remembers, for the saved-games filter, whether a review found a brilliant move. */
const note = async (name: string | undefined, game: GameRecord, reviewed: ReviewedMove[]) => {
  if (!name) return
  await setMark('brilliant', name, reviewed.some((m) => m.cls === 'brilliant'))
  await setSummary(name, summarise(game, reviewed))
}

// Finished games are reviewed quietly, one at a time, so the filter knows about them.
const background = createReview()
let checking: Promise<unknown> = Promise.resolve()
let busy: string | undefined // the game being reviewed quietly
let onScreen: string | undefined // the game whose review is open, which does the same work
function check(game: GameRecord, name = fileOf(game)) {
  checking = checking
    .then(async () => {
      const found = await savedReview(game)
      if (!found && name && name === onScreen) return // checked again once that screen closes
      busy = name
      const reviewed = found ?? (await background.review(game, (done, total) => play.scorecard(game, done / total)))
      play.scorecard(game, reviewed)
      if (!found) await keepReview(game, reviewed, DEPTHS.Normal)
      await note(name, game, reviewed)
    })
    .catch((error) => {
      play.scorecard(game, undefined)
      if (!name || name !== onScreen) say(`Could not check the game: ${error}`)
    })
    .finally(() => (busy = undefined))
}
/** Some awards depend on a review, so look once it is done. */
const checkAwards = () =>
  (checking = checking
    .then(async () => {
      const games = await finishedGames()
      const won = fresh(awards(games))
      announce([...won, ...freshStars(games)], won.length ? 'award' : 'star')
    })
    .catch(() => {}))
/** Shows the stars on the bots, and returns those just earned. */
function freshStars(games: Finished[]) {
  const all = stars(games)
  play.stars(all)
  return fresh(Object.values(all).flat(), 'stars')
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
  if (view === 'game') void play.refresh()
}

function mark(id: string) {
  for (const button of app.querySelectorAll<HTMLElement>('nav button')) {
    if (button.dataset.id === id) button.setAttribute('aria-current', 'page')
    else button.removeAttribute('aria-current')
  }
}

/** The finished review on screen, for the export. */
let graded: ReviewedMove[] | undefined
other.addEventListener('reviewed', (event) => (graded = (event as CustomEvent<ReviewedMove[]>).detail))

/** `key` is the game's name on the Improve screen. */
function review(game: GameRecord, name = fileOf(game), key = name && `bot:${name}`, scale?: Scale) {
  show('other')
  const exporter = document.createElement('button')
  exporter.textContent = 'Export PGN'
  exporter.dataset.id = 'export'
  graded = undefined
  exporter.addEventListener('click', () => showExport(toPgn(game), (text) => exportGame(game, text), graded && annotatedPgn(game, graded)))
  const body = document.createElement('div')
  other.append(body)
  // The same game under quiet review: this screen takes over, instead of both doing the work.
  onScreen = name
  if (name && busy === name) background.cancel()
  const close = mountReview(
    body,
    game,
    (reviewed, depth) =>
      attempt('Could not save the review', async () => {
        await keepReview(game, reviewed, depth)
        await note(name, game, reviewed)
        void checkAwards()
        if (key && depth > DEPTHS.Normal) await restudy(key, game, reviewed)
      }),
    (depth) => savedReview(game, depth),
    // Kept only to save time, so a failure doesn't matter.
    { saved: (reviewed) => savedRatings(game, reviewed, scale), keep: (reviewed, found) => void keepRatings(game, reviewed, found, scale).catch(() => {}) },
    scale,
  )
  leave = () => {
    close()
    onScreen = undefined
    // Left before it was done: finish it quietly. Otherwise the kept review is found at once.
    if (name && !graded && mySide(game) && game.result !== '*') {
      check(game, name)
      void checkAwards()
    }
  }
  body.querySelector('.report')!.append(exporter)
}

const importPgn = () =>
  attempt('Could not open', async () => {
    const here = screen
    const text = await openGame()
    if (text === undefined || here !== screen) return
    const games = splitGames(text)
    if (games.length > 1) choose(games)
    else reviewImport(text)
  })

/** Imports open from Analysis, so that stays marked. */
function reviewImport(text: string) {
  review(fromPgn(text), undefined, undefined, /^\[(Site|Link) "[^"]*chess\.com/im.test(text) ? 'chesscom' : undefined)
  mark('explore')
}

/** Lists the games of one file, to review them one after another. */
function choose(games: string[]) {
  show('other')
  mark('explore')
  mountPicker(other, games, (text) =>
    attempt('Could not open', async () => {
      reviewImport(text)
      const back = document.createElement('button')
      back.textContent = '‹ Games in this file'
      back.addEventListener('click', () => choose(games))
      other.querySelector('.report')!.prepend(back)
    }),
  )
}

/** For display: an unreadable list shows as empty instead of hiding the games. Not for results, which coached games must stay out of. */
const marks = (mark: Mark) => marked(mark).catch((error) => (say(`Could not read your ${mark} games: ${error instanceof Error ? error.message : error}`), new Set<string>()))

const asked = new Set<string>() // games already queued for a quiet review
const PAGE = 100 // saved games shown at a time
const QUIET = 20 // older games reviewed quietly each time the list opens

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
        limit = PAGE
        draw()
      }),
    )
    wrap.append(box, ` ${label} `)
    filters.append(wrap)
  }
  tick('Favorites only', favoritesOnly, (on) => (favoritesOnly = on))
  tick('With brilliant moves', brilliantOnly, (on) => (brilliantOnly = on))
  const search = document.createElement('input')
  search.type = 'search'
  search.placeholder = 'Search: date, name, result or moves'
  search.setAttribute('aria-label', 'Search saved games')
  search.className = 'search'
  search.disabled = true
  const list = document.createElement('ul')
  const more = document.createElement('button')
  more.textContent = 'Show more'
  more.hidden = true
  let limit = PAGE
  const strip = document.createElement('p')
  strip.className = 'last10'
  const title = document.createElement('h2')
  title.textContent = 'Saved games'
  other.append(title, strip, search, filters, list, more)
  await settled()
  const games = await listGames()
  const starred = await marks('favorites')
  let brilliant = await marks('brilliant')
  const details = await summaries().catch(() => ({}) as Awaited<ReturnType<typeof summaries>>)
  const coachedNames = await marks('coached')
  if (here !== screen) return // the user moved on while the files loaded

  const texts = new Map<string, string>() // what the search looks through
  function found({ name, game }: (typeof games)[number]) {
    const words = search.value.trim().toLowerCase()
    if (!words) return true
    let text = texts.get(name)
    if (text === undefined) texts.set(name, (text = (game
      ? `${game.date} ${game.white} ${game.black} ${game.result} ${details[name]?.opening ?? ''} ${game.moves.map((m) => m.san).join(' ')}`
      : name).toLowerCase()))
    return text.includes(words)
  }

  function draw() {
    const shown = pick(games, filter, details).filter(
      (g) => (!favoritesOnly || starred.has(g.name)) && (!brilliantOnly || brilliant.has(g.name)) && found(g),
    )
    menus.count(shown.length)
    more.hidden = shown.length <= limit
    list.replaceChildren(
      ...shown.slice(0, limit).map((entry) => {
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
          const { white, black, result, date, moves, timeControl } = entry.game
          const turns = Math.ceil(moves.length / 2)
          const info = details[entry.name]
          const button = document.createElement('button')
          // textContent, never HTML: these names come from files.
          const part = (tag: string, text: string, className = '') => {
            const node = document.createElement(tag)
            node.textContent = text
            node.className = className
            return node
          }
          const meta = [timeLabel(timeControl), info?.opening, `${turns} ${turns === 1 ? 'move' : 'moves'}`, date]
          const head = part('span', '', 'head')
          head.append(part('b', `${white} vs ${black}${result === '*' ? ' (unfinished)' : ''}`))
          button.append(head, part('span', meta.filter(Boolean).join('  ·  '), 'meta'))
          if (info?.accuracy !== undefined) {
            const pill = part('span', `${info.accuracy.toFixed(1)}%`, 'accuracy')
            pill.title = 'Your accuracy'
            button.append(pill)
          }
          item.dataset.result = outcome(entry.game) ?? 'none'
          button.setAttribute('aria-label', `${white} vs ${black}, ${result === '*' ? 'unfinished' : result}, ${meta.filter(Boolean).join(', ')}`)
          if (brilliant.has(entry.name)) {
            button.title = 'has a brilliant move'
            head.querySelector('b')!.insertAdjacentHTML('beforeend', icon('brilliant'))
          }
          button.className = 'open'
          button.addEventListener('click', () => {
            // The review would show the best moves.
            if (cups.saved?.event?.file === entry.name && entry.game.result === '*') return say('This tournament game is not over. Finish it first, then review it.')
            if (rated.ledger?.pending?.file === entry.name) return say('This rated game is not over. Finish it first, then review it.')
            review(entry.game, entry.name)
          })
          item.append(button)
        } else item.append(`${entry.name}: ${entry.error}`)
        const bin = document.createElement('button')
        bin.textContent = 'Delete'
        bin.addEventListener('click', () =>
          attempt('Could not delete the game', async () => {
            if (!rated.ledger || rated.unsure) await rated.refresh() // it may have ended meanwhile
            const pending = rated.ledger?.pending?.file === entry.name
            if (pending && play.playingRated()) throw new Error('you are playing it. Finish it or resign first.')
            const current = play.current()
            if (current && fileOf(current) === entry.name && cups.ours(current)) throw new Error('you are playing it in your tournament. Finish it or resign first.')
            const counts = pending && !rated.ledger?.pending?.idle ? ' It is an unfinished rated game, so it counts as a loss.' : ''
            const sure = await ask(`Delete this game? This cannot be undone.${counts}`, { title: 'Delete game', kind: 'warning' })
            if (!sure) return
            await rated.deleting(entry.name)
            try {
              await deleteGame(entry.name, entry.game, () => rated.deleted(entry.name))
            } catch (error) {
              await rated.kept(entry.name).catch(() => {})
              throw error
            }
            games.splice(games.indexOf(entry), 1)
            if (here === screen) draw()
          }),
        )
        item.append(bin)
        return item
      }),
    )
    if (!shown.length)
      list.textContent = search.value.trim() || filter.result !== ANY.result || filter.bot !== ANY.bot ? 'No games match.' : brilliantOnly
        ? 'No brilliant moves found yet. Finished and reviewed games are checked.'
        : favoritesOnly ? 'No favorites yet.' : 'No saved games yet. Every game you play is kept here.'
    if (!games.length) list.insertAdjacentHTML('afterend', PLAY_BUTTON)
  }
  const again = () => ((limit = PAGE), draw())
  more.addEventListener('click', () => ((limit += PAGE), draw()))
  const menus = filterMenus(games, again)
  if (games.length) filters.after(menus.row)
  // The newest ten finished games against the bot (coached games don't count, as in Stats).
  const lately = recent(games.flatMap((g) => (g.game && !coachedNames.has(g.name) ? [g.game] : [])))
  if (lately.length) {
    const tally = (kind: string) => lately.filter((o) => o === kind).length
    const label = document.createElement('span')
    label.textContent = `Last ${lately.length}: ${tally('win')} W, ${tally('draw')} D, ${tally('loss')} L`
    strip.append(label, ...lately.map((o) => {
      const dot = document.createElement('i')
      dot.dataset.result = o
      dot.title = o
      return dot
    }))
  }
  // Older games get their accuracy and opening filled in quietly, newest first.
  let quiet = 0
  for (const g of games) {
    if (quiet === QUIET) break // a big old library would keep the Mac busy for hours
    if (g.game && mySide(g.game) && g.game.result !== '*' && !details[g.name] && !asked.has(g.name)) {
      asked.add(g.name)
      quiet++
      check(g.game, g.name)
    }
  }
  filters.querySelectorAll('input').forEach((box) => (box.disabled = false))
  search.disabled = false
  search.addEventListener('input', again)
  draw()
}

async function stats() {
  show('other')
  mark('stats')
  const here = screen
  await settled()
  const games = await listGames()
  const coached = await marked('coached') // hints and take-backs would flatter the rating
  const details = await summaries().catch(() => ({}) as Awaited<ReturnType<typeof summaries>>)
  if (!play.playingRated()) await rated.refresh().catch((error) => say(`Could not load your Elo: ${error}`))
  const solved = await readPuzzles().catch((error) => void say(`Could not load your puzzle Elo: ${error}`))
  if (here !== screen) return
  renderStats(other, games.flatMap((g) => (g.game && !coached.has(g.name) ? [{ game: g.game, summary: details[g.name] }] : [])), rated.ledger)
  renderPuzzleStats(other.querySelector('.page')!, solved)
}

/** Your saved games against the bot, oldest first, without coached ones. */
async function finishedGames(): Promise<Finished[]> {
  await settled()
  const games = await listGames()
  const [coached, brilliant] = [await marked('coached'), await marks('brilliant')]
  const details = await summaries().catch(() => ({}) as Awaited<ReturnType<typeof summaries>>)
  return games.reverse().flatMap(({ name, game }) =>
    game && !coached.has(name) ? [{ game, summary: details[name], brilliant: brilliant.has(name) }] : [],
  )
}

async function showAwards() {
  show('other')
  mark('awards')
  const here = screen
  const all = awards(await finishedGames())
  if (here !== screen) return
  fresh(all) // seen now
  renderAwards(other, all)
}
el('awards').addEventListener('click', () => attempt('Could not list awards', showAwards))
backfill(async () => {
  const [games, solved] = [await listGames(), await readPuzzles()]
  return [...games.flatMap(({ game }) => (game && botOf(game) && game.result !== '*' ? [game] : [])), ...(solved?.tries.filter((t) => t.score) ?? [])].map((x) => x.date)
})
// So awards and stars earned before these features arrived are not announced as new.
void finishedGames().then((games) => (fresh(awards(games)), freshStars(games)), (error) => say(`Could not list your games: ${error instanceof Error ? error.message : error}`))

/** What to do today. A part that can't be read counts as nothing, so the rest still shows. */
async function daily() {
  show('other')
  mark('today')
  dayShown = today()
  const here = screen
  const or = <T>(what: Promise<T>, instead: T) => what.catch(() => instead)
  await settled()
  const listing = listGames()
  const [games, days, solved, book, went, lines, mine, ends, own] = await Promise.all([
    listing, or(readDays(), new Set<number>()), or(readPuzzles(), undefined), or(readBook(), {}), or(readProgress(), {}), or(openingsFile.read(), undefined), or(sources(listing), []), or(readEnds(), {} as Record<string, string>), or(ownFile.read(), undefined),
  ])
  if (here !== screen) return
  if (!play.playingRated()) await rated.refresh().catch(() => {}) // it says who is waiting
  if (here !== screen) return
  // Each counts on the day it ended.
  const finished = games.flatMap(({ name, game }) => (game && botOf(game) && game.result !== '*' ? [{ ...game, date: ends[name] ?? game.date }] : []))
  const day = today()
  const newest = games[0]?.game
  const rival = newest?.result === '*' && newest.moves.length ? rated.pendingIn(games[0].name)?.opponent ?? botOf(newest)?.name ?? (botOf(newest) && 'the bot') : undefined
  const checked = known(mine, book)
  const studied = mine.flatMap(({ key }) => checked[key] ?? []) // newest first
  // If what you have done can't be read, no plan is made now, so that a poor one isn't kept all week.
  const plan = await Promise.all([lessonsFile.read(), endgamesFile.read()])
    .then(([taught, drilled]) => weekPlan(() => make(studied, taught ?? {}, drilled ?? {}, day)))
    .catch((error) => (say(`Could not open your plan: ${error instanceof Error ? error.message : error}`), null))
  if (here !== screen) return
  const mistakes = puzzles(checked)
  const states = [...LINES, ...ownLines(own ?? [])].map((line) => lineState(line, lines ?? {}, day))
  renderToday(
    other,
    {
      games: finished, playedToday: getPref('played') === String(day), unfinished: rival, days, tries: solved?.tries ?? [],
      dailyDone: solved?.daily?.day === day,
      mistakes: { due: due(mistakes, went, day).length, all: mistakes.length },
      lines: { due: states.filter((s) => s === 'due').length, started: states.filter((s) => s !== 'new').length },
    },
    day,
    (id) => {
      if (id === 'daily') setPref('puzzles', solved?.daily?.day === day ? 'Rated' : 'Daily')
      el(id === 'daily' ? 'puzzles' : id).click()
    },
  )
  if (plan === null) return
  renderPlan(other, plan, studied.length, (step) => {
    say('')
    if (step === 'lesson') lessons(plan!.lesson)
    else if (step === 'drill') endgames(plan!.drill)
    else practiceTheme(plan!.puzzles)
  })
}
/** The day on the Today screen, which moves on while the app is left open. */
let dayShown: number | undefined
addEventListener('focus', () => {
  if (dayShown !== today() && app.querySelector('nav [data-id="today"][aria-current]')) el('today').click()
})
el('today').addEventListener('click', () => attempt('Could not open Today', daily))

function settings() {
  show('other')
  mark('settings')
  renderSettings(other)
  if (!android) mountBackup(other.querySelector('.page')!)
}

function practiceTheme(theme: string) {
  setPref('puzzles', 'Themes')
  setPref('puzzle-theme', theme)
  el('puzzles').click()
}

function lessons(first?: string) {
  show('other')
  mark('lessons')
  const body = document.createElement('div')
  other.append(body)
  leave = mountLessons(body, practiceTheme, first)
}
el('lessons').addEventListener('click', () => (say(''), lessons()))

function openings() {
  show('other')
  mark('openings')
  const body = document.createElement('div')
  other.append(body)
  leave = mountOpenings(body, ownMoves, explore)
}
el('openings').addEventListener('click', () => (say(''), openings()))

function endgames(first?: string) {
  show('other')
  mark('endgames')
  const body = document.createElement('div')
  other.append(body)
  leave = mountEndgames(body, first)
}
el('endgames').addEventListener('click', () => (say(''), endgames()))

el('vision').addEventListener('click', () => {
  say('')
  show('other')
  mark('vision')
  leave = mountVision(other)
})

const ownMoves = createMine(sources)

function explore() {
  show('other')
  mark('explore')
  const body = document.createElement('div')
  other.append(body)
  leave = mountExplore(body, importPgn, ownMoves)
}
el('explore').addEventListener('click', () => (say(''), explore()))

function about() {
  show('other')
  mark('about')
  // Fixed text of ours, so safe as HTML. The address is not a link: the app opens no websites.
  other.innerHTML = `
    <div class="about">
      <h2>Bunker Bishop</h2>
      <p>Version ${version} (beta)</p>
      <p>Found a bug? Tell us at <code>https://github.com/liam-newberry/Bunker-Bishop/issues</code></p>
      <p>Copyright © 2026 the Bunker Bishop authors. Free software under the GNU General Public License, version 3 or later.</p>
      <p>It comes with ABSOLUTELY NO WARRANTY. You may share and change it under that license.</p>
      <p>Everything runs on this device. The app goes online only when you ask for your games from Chess.com or Lichess.</p>
      <p>Source code: <code>https://github.com/liam-newberry/Bunker-Bishop</code></p>
      <p>Bot: Maia-3 by the University of Toronto CSSLab. Review: Stockfish. Board: chessground and chessops by Lichess and Niklas Fiekas. Pieces: Colin M.L. Burnett. Puzzles: Lichess and its players.</p>
      <h3>Licenses</h3>
      <pre data-id="licenses">Loading…</pre>
    </div>`
  const box = el('licenses')
  fetch('/licenses.txt')
    .then((r) => (r.ok ? r.text() : Promise.reject(r.status)))
    .then((text) => (box.textContent = text))
    .catch((error) => (box.textContent = `Could not load the licenses: ${error}`))
}

/** Games from chess.com and Lichess. They never join the saved games, so Stats stays about the bot. */
function online() {
  say('')
  show('other')
  mark('online')
  leave = mountOnline(other, (game, site, key) => {
    review(game, undefined, key, site === 'chesscom' ? site : undefined)
    const back = document.createElement('button')
    back.textContent = '‹ Online games'
    back.addEventListener('click', online)
    other.querySelector('.report')!.prepend(back)
  })
}

el('puzzles').addEventListener('click', () => {
  say('')
  show('other')
  mark('puzzles')
  leave = mountPuzzles(other)
})

el('improve').addEventListener('click', () => {
  say('')
  show('other')
  mark('improve')
  leave = mountImprove(other)
})

const keep = (game: GameRecord) => attempt('Could not save the game', () => saveGame(game, () => Promise.all([ledgers.linked(), events.linked()])))

/** Only the newest saved game is offered, so an old one never resurfaces. */
async function unfinished() {
  await flush() // a finished game that isn't saved as finished yet must not come back
  const newest = await newestGame()
  if (!newest?.game) return
  adopt(newest.game, newest.name)
  return newest.game
}

const coached = async (game: GameRecord) => (await marks('coached')).has(fileOf(game) ?? '')

/** A quick Stockfish look, for draw offers. */
async function judge(fen: string) {
  const engine = createStockfish()
  try {
    return (await engine.evaluate(fen)).cp
  } finally {
    engine.close()
  }
}

/** Your rating as the Stats screen estimates it, from the same games. */
async function estimate() {
  await settled()
  const [games, coached] = [await listGames(), await marked('coached')]
  return history(games.flatMap((g) => (g.game && !coached.has(g.name) ? [g.game] : []))).pop()?.rating
}

const ledgers = afterGames(flush, writeLedger, (ledger) => !!ledger.pending)
onClosing(ledgers.settled)
const rated = createRated({
  read: readLedger,
  write: ledgers.write,
  fileOf,
  find: (file) => inFile(file),
  estimate,
  problem: (error) => say(`Could not save your Elo: ${error}`),
})

/** The saved game in this file. */
const inFile = async (file: string) => {
  await settled()
  return readGame(file)
}
const cupFile = jsonFile<Tournaments>('tournament.json', 'tournament', isSaved)
const events = afterGames(flush, cupFile.write, ({ event }) => !!event?.file)
onClosing(events.settled)
const cups = createKeeper({
  read: cupFile.read,
  write: events.write,
  fileOf,
  find: inFile,
  problem: (error) => say(`Could not save the tournament: ${error}`),
})

async function tournaments() {
  show('other')
  mark('tournaments')
  const here = screen
  const waiting = await cups.refresh()
  if (here !== screen) return
  const { event } = cups.saved!
  renderTournament(other, cups.saved!, !!waiting, {
    begin: (kind, control) =>
      void attempt('Could not start the tournament', async () => {
        const elo = Math.round((await estimate()) ?? 1000)
        if (here !== screen) return
        cups.begin(kind, elo, control, new Date().toLocaleDateString('sv').replaceAll('-', '.'))
        await tournaments()
      }),
    quit: () =>
      void attempt('Could not leave the tournament', async () => {
        if (event && !eventOver(event)) {
          const sure = await ask('Leave this tournament? Its results so far are lost. Your games stay saved.', { title: 'Leave tournament', kind: 'warning' })
          if (!sure) return
        }
        cups.quit()
        if (here === screen) await tournaments()
      }),
    play() {
      const current = play.current()
      if (current && cups.ours(current)) return show('game')
      // The game may have ended while this screen was open.
      if (cups.saved!.event !== event) return void attempt('Could not open tournaments', tournaments)
      const match = event && yourMatch(event)
      if (!match) return
      const problem = play.busy()
      if (problem) return say(problem)
      if (waiting) adopt(waiting, event.file!)
      const white = match.white === YOU
      const game = play.playNamed(white ? match.black : match.white, white ? 'white' : 'black', event.control, waiting)
      if (!game) return
      cups.started(game)
      say('')
      show('game')
    },
  })
}
void cups.refresh().catch(() => {}) // so a game carried on from the Play screen is known as its own
el('tournaments').addEventListener('click', () => attempt('Could not open tournaments', tournaments))

const play = mountGame(el('game'), {
  inEvent: cups.ours,
  fileOf,
  onEvent() {
    el('tournaments').click()
    const { event, past } = cups.saved ?? {}
    if (event && eventOver(event) && past?.[0].place === 1) confetti()
  },
  rated,
  judge,
  bot: createBot(),
  thinkTime,
  unfinished,
  onReview: (game) => review(game),
  coached,
  onMove(game) {
    void keep(game)
    cups.kept(game)
  },
  onCoached: (game) =>
    attempt('Could not mark the coached game', async () => {
      const name = fileOf(game)
      if (name) await setMark('coached', name, true)
    }),
  onGameEnd(game) {
    lastGame = game
    el('last').hidden = false
    setTimeout(match.refresh) // once this game is on its way to disk
    keep(game)
    if (cups.finished(game) && app.querySelector('nav [data-id="tournaments"][aria-current]')) el('tournaments').click()
    if (game.moves.length) {
      setPref('played', String(today()))
      void trained().catch(() => {})
      const [name, date] = [fileOf(game), new Date().toLocaleDateString('sv').replaceAll('-', '.')]
      if (name && date !== game.date) void endedOn(name, date).catch(() => {})
    }
    check(game)
    void checkAwards()
  },
})
// The review asks for this with the position on its board.
other.addEventListener('playfrom', (event) => {
  const problem = play.playFrom((event as CustomEvent<string>).detail)
  if (problem) return say(problem)
  say('')
  show('game')
})
el('today').click()
el('play').addEventListener('click', () => (say(''), show('game')))
// Empty screens offer a way on.
other.addEventListener('click', (event) => (event.target as HTMLElement).closest('[data-go]') && el('play').click())
const match = mountMatch(app.querySelector('[data-id="setup"]')!, estimate)
// The last moves, results and clocks get to the disk before the window goes.
void (async () => getCurrentWindow().onCloseRequested(async () => void (await finishUp())))().catch(() => {}) // no window outside the app
const slider = el('volume') as HTMLInputElement
slider.value = String(volume)
slider.addEventListener('input', () => setVolume(Number(slider.value)))
slider.addEventListener('change', () => playMove('e4')) // hear the new level
el('about').addEventListener('click', () => (say(''), about()))
el('online').addEventListener('click', online)

/** The button of that name on whichever screen is showing. */
const shown = (id: string) =>
  [...app.querySelectorAll<HTMLButtonElement>(`section:not([hidden]) [data-id="${id}"]`)].find(
    (b) => !b.disabled && b.offsetParent,
  )

if (android) installAndroid().catch((error) => say(`Could not set up the back button: ${error}`))
else installMenu({
  open: (to) => (to === 'import' ? void importPgn() : el(to).click()),
  press(id) {
    if (id === 'newgame') {
      el('play').click()
      // While a game is running the form is away, so this just goes back to it.
      app.querySelector<HTMLButtonElement>('[data-id="setup"]:not([hidden]) button.primary:not(:disabled)')?.click()
    } else if (id === 'export' && !shown(id)) say('Open a game to export it.')
    else shown(id)?.click()
  },
  changed() {
    slider.value = String(volume)
    if (app.querySelector('nav [data-id="settings"][aria-current]')) settings()
  },
}).then(
  ({ sync }) => {
    document.addEventListener('settings', () => void sync())
    slider.addEventListener('change', () => void sync())
  },
  (error) => say(`Could not make the menu: ${error}`),
)
el('stats').addEventListener('click', () => attempt('Could not list games', stats))
el('settings').addEventListener('click', () => (say(''), settings()))
applySettings()
if (!getPref('guided')) showGuide()
el('saved').addEventListener('click', () => attempt('Could not list games', saved))
el('last').addEventListener('click', () => lastGame && review(lastGame))
