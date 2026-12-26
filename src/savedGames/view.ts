// The Saved games screen.
import { ANY, pick } from '../filters/filters'
import { filter, filterMenus } from '../filters/view'
import { listGames, setMark, settled, summaries, type Listed, type Mark } from '../library'
import { icon } from '../review/icons'
import { mySide, outcome, recent, timeLabel } from '../saved'
import { PLAY_BUTTON } from '../screens'
import type { GameRecord } from '../types'

export interface SavedDeps {
  /** Whether this screen still shows. */
  onScreen: () => boolean
  /** Runs an action and shows what went wrong. */
  attempt: (what: string, action: () => Promise<unknown>) => Promise<unknown>
  marks: (mark: Mark) => Promise<Set<string>>
  open: (game: GameRecord, name: string) => void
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

const asked = new Set<string>() // games already queued for a quiet review
let favoritesOnly = false
let brilliantOnly = false
const PAGE = 100 // saved games shown at a time
const QUIET = 20 // older games reviewed quietly each time the list opens

/** Fills `root`. Nothing more happens once `onScreen` says the user moved on. */
export async function mountSaved(root: HTMLElement, { onScreen, attempt, marks, open, check, remove }: SavedDeps) {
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
  root.append(title, strip, search, filters, list, more)
  await settled()
  const games = await listGames()
  const starred = await marks('favorites')
  let brilliant = await marks('brilliant')
  const details = await summaries().catch(() => ({}) as Awaited<ReturnType<typeof summaries>>)
  const coachedNames = await marks('coached')
  if (!onScreen()) return // the user moved on while the files loaded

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
      const { white, black, result, date, moves, timeControl } = entry.game
      const turns = Math.ceil(moves.length / 2)
      const info = details[entry.name]
      const button = document.createElement('button')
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
      button.addEventListener('click', () => open(entry.game, entry.name))
      item.append(button)
    } else item.append(`${entry.name}: ${entry.error}`)
    const bin = document.createElement('button')
    bin.textContent = 'Delete'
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

  function draw() {
    const shown = pick(games, filter, details).filter(
      (g) => (!favoritesOnly || starred.has(g.name)) && (!brilliantOnly || brilliant.has(g.name)) && found(g),
    )
    menus.count(shown.length)
    more.hidden = shown.length <= limit
    list.replaceChildren(...shown.slice(0, limit).map(row))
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
