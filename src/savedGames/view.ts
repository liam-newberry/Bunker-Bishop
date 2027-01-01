// The Saved games screen.
import { shortDate } from '../dates'
import { pick } from '../filters/filters'
import { matcher, searchable, type Searchable } from '../filters/search'
import { filter, filterMenus, narrowed } from '../filters/view'
import { listGames, setMark, settled, summaries, type Listed, type Mark } from '../library'
import { icon } from '../review/icons'
import { faceOf } from '../characters/faces'
import { botOf, mySide, outcome, recent, timeLabel, titleOf } from '../saved'
import { PLAY_BUTTON } from '../screens'
import type { GameRecord } from '../types'

export interface SavedDeps {
  /** Whether this screen still shows. */
  onScreen: () => boolean
  /** Runs an action and shows what went wrong. */
  attempt: (what: string, action: () => Promise<unknown>) => Promise<unknown>
  marks: (mark: Mark) => Promise<Set<string>>
  open: (game: GameRecord, name: string) => void
  /** The games waiting for a quiet review. A `checked` event with the name follows each. */
  queued: Set<string>
  /** Reviews it quietly. */
  check: (game: GameRecord, name: string) => void
  /** Asks first. False if the user said no. */
  remove: (entry: Listed) => Promise<boolean>
}

// textContent, never HTML: these names come from files.
const part = (tag: string, text: string, className = '') => {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = className
  return node
}

const WORDS = { win: 'Win', loss: 'Loss', draw: 'Draw' }
const BIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>'

const asked = new Set<string>() // games already queued for a quiet review
let favoritesOnly = false
let brilliantOnly = false
let words = '' // typed in the search
let place: { scroll: number; limit: number } | undefined // where the list was when a game was opened
const PAGE = 100 // saved games shown at a time
const QUIET = 20 // older games reviewed quietly each time the list opens

/** Shows the list as it was, instead of from the top. */
export const keepPlace = (keep: boolean) => void (keep || (place = undefined))

/** Fills `root`. Nothing more happens once `onScreen` says the user moved on. */
export async function mountSaved(root: HTMLElement, { onScreen, attempt, marks, open, check, remove, queued }: SavedDeps) {
  const filters = document.createElement('p')
  filters.className = 'ticks'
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
  search.placeholder = 'Search, like “Pip win white” or “French Dec 28”'
  search.setAttribute('aria-label', 'Search saved games')
  search.className = 'search'
  search.disabled = true
  search.value = words
  const line = document.createElement('div')
  line.className = 'find'
  const panel = document.createElement('div')
  panel.className = 'filters'
  panel.hidden = true
  const opener = document.createElement('button')
  opener.disabled = true
  opener.setAttribute('aria-expanded', 'false')
  opener.addEventListener('click', () => {
    panel.hidden = !panel.hidden
    opener.setAttribute('aria-expanded', String(!panel.hidden))
  })
  /** Filters stay on while the app is open, so the button says how many are. */
  const label = () => {
    const on = Number(favoritesOnly) + Number(brilliantOnly) + narrowed()
    opener.textContent = on ? `Filter (${on})` : 'Filter'
    opener.classList.toggle('on', on > 0)
  }
  label()
  line.append(search, opener)
  panel.append(filters)
  const list = document.createElement('ul')
  const more = document.createElement('button')
  more.textContent = 'Show more'
  more.hidden = true
  let limit = place?.limit ?? PAGE
  const strip = document.createElement('p')
  strip.className = 'last10'
  const title = document.createElement('h2')
  title.textContent = 'Saved games'
  root.append(title, strip, line, panel, list, more)
  await settled()
  const games = await listGames()
  const starred = await marks('favorites')
  let brilliant = await marks('brilliant')
  const details = await summaries().catch(() => ({}) as Awaited<ReturnType<typeof summaries>>)
  const coachedNames = await marks('coached')
  if (!onScreen()) return // the user moved on while the files loaded

  const rows = new Map<string, HTMLElement>() // those on the page
  const texts = new Map<string, Searchable>() // what the search looks through
  function searched() {
    const fits = matcher(search.value)
    return ({ name, game }: Listed) => {
      let text = texts.get(name)
      if (!text) texts.set(name, (text = game ? searchable(game, details[name]?.opening) : { about: name.toLowerCase(), moves: '', facts: [] }))
      return fits(text)
    }
  }

  /** One game: its star, the button that opens it, and Delete. */
  function row(entry: Listed) {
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
      const { result, date, moves, timeControl } = entry.game
      const [name, how, mine] = [titleOf(entry.game), outcome(entry.game), mySide(entry.game)]
      const ended = result === '*' ? 'Unfinished' : how ? WORDS[how] : ''
      const turns = Math.ceil(moves.length / 2)
      const info = details[entry.name]
      const button = document.createElement('button')
      const portrait = faceOf(botOf(entry.game)?.name)
      const picture = part('span', name[0], 'avatar')
      picture.setAttribute('aria-hidden', 'true')
      if (portrait) picture.innerHTML = portrait // our own drawing
      button.append(picture)
      const meta = [mine && (mine === 'white' ? 'As White' : 'As Black'), timeLabel(timeControl), `${turns} ${turns === 1 ? 'move' : 'moves'}`, shortDate(date)]
      const head = part('span', '', 'head')
      head.append(part('b', name))
      if (ended) head.append(part('span', ended))
      const about = part('span', '', 'meta')
      if (info?.opening) about.append(part('b', info.opening), '  ·  ')
      about.append(meta.filter(Boolean).join('  ·  '))
      button.append(head, about)
      if (info?.accuracy !== undefined) {
        const pill = part('span', `${info.accuracy.toFixed(1)}%`, 'accuracy')
        pill.title = 'Your accuracy'
        button.append(pill)
      } else if (queued.has(entry.name)) button.append(part('span', 'Checking…', 'accuracy waiting'))
      item.dataset.result = how ?? 'none'
      button.setAttribute('aria-label', `${name}, ${ended || result}, ${[info?.opening, ...meta].filter(Boolean).join(', ')}`)
      if (brilliant.has(entry.name)) {
        button.title = 'has a brilliant move'
        head.querySelector('b')!.insertAdjacentHTML('beforeend', icon('brilliant'))
      }
      button.className = 'open'
      button.addEventListener('click', () => {
        place = { scroll: root.closest('.screen')?.scrollTop ?? 0, limit }
        open(entry.game!, entry.name)
      })
      item.append(button)
    } else item.append(`${entry.name}: ${entry.error}`)
    const bin = document.createElement('button')
    bin.innerHTML = BIN
    bin.title = 'Delete'
    bin.setAttribute('aria-label', 'Delete')
    bin.addEventListener('click', () =>
      attempt('Could not delete the game', async () => {
        if (!(await remove(entry))) return
        games.splice(games.indexOf(entry), 1)
        if (onScreen()) draw()
      }),
    )
    item.append(bin)
    return item
  }

  function matching() {
    const found = searched()
    return pick(games, filter, details).filter(
      (g) => (!favoritesOnly || starred.has(g.name)) && (!brilliantOnly || brilliant.has(g.name)) && found(g),
    )
  }
  let drawn = '' // the games on the list, in order
  const order = (shown: Listed[]) => shown.map((g) => g.name).join()

  function draw() {
    const shown = matching()
    drawn = order(shown)
    menus.count(shown.length, hiding())
    label()
    more.hidden = shown.length <= limit
    rows.clear()
    list.replaceChildren(...shown.slice(0, limit).map((entry) => (rows.set(entry.name, row(entry)), rows.get(entry.name)!)))
    if (!shown.length)
      list.textContent = search.value.trim() || narrowed() ? 'No games match.' : brilliantOnly
        ? 'No brilliant moves found yet. Finished and reviewed games are checked.'
        : favoritesOnly ? 'No favorites yet.' : 'No saved games yet. Every game you play is kept here.'
    if (!games.length) list.insertAdjacentHTML('afterend', PLAY_BUTTON)
  }
  const again = () => ((limit = PAGE), (words = search.value), draw())
  more.addEventListener('click', () => ((limit += PAGE), draw()))
  const hiding = () => favoritesOnly || brilliantOnly || narrowed() > 0 || !!search.value.trim()
  const menus = filterMenus(games, again, () => {
    favoritesOnly = brilliantOnly = false
    filters.querySelectorAll('input').forEach((box) => (box.checked = false))
    search.value = ''
    opener.focus() // the button that was pressed goes away
  })
  if (games.length) {
    panel.append(menus.row)
    panel.after(menus.counter)
  } else line.hidden = true
  // The newest ten finished games against the bot (coached games don't count, as in Stats).
  const lately = recent(games.flatMap((g) => (g.game && !coachedNames.has(g.name) ? [g.game] : [])))
  if (lately.length) {
    const tally = (kind: string) => lately.filter((o) => o === kind).length
    const tallies = document.createElement('span')
    tallies.textContent = `Last ${lately.length}: ${tally('win')} W, ${tally('draw')} D, ${tally('loss')} L`
    strip.append(tallies, ...lately.map((o) => {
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
  search.disabled = opener.disabled = false
  search.addEventListener('input', again)
  draw()
  if (place) root.closest('.screen')?.scrollTo(0, place.scroll)
  // A check that finishes changes its own row, so the list stays where you are. Only if other games fit now is it all drawn again.
  document.addEventListener('checked', async function show(event) {
    if (!onScreen()) return document.removeEventListener('checked', show)
    const { detail: name } = event as CustomEvent<string>
    Object.assign(details, await summaries().catch(() => ({})))
    brilliant = await marks('brilliant')
    texts.delete(name)
    const [old, entry] = [rows.get(name), games.find((g) => g.name === name)]
    if (!onScreen()) return
    if (order(matching()) !== drawn) {
      const focused = [...rows].find(([, item]) => item.contains(document.activeElement))
      const which = focused && [...focused[1].querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement)
      draw()
      if (focused) rows.get(focused[0])?.querySelectorAll('button')[which!]?.focus()
      return
    }
    if (!old || !entry) return
    const at = [...old.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement)
    const fresh = row(entry)
    old.replaceWith(fresh)
    rows.set(name, fresh)
    fresh.querySelectorAll('button')[at]?.focus()
  })
}
