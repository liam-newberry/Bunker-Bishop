// The menus behind Filter on the saved-games list, the count of games, and the way back to all of them.
import { ANY, bots, COLORS, HIDING, RESULTS, SORTS, times, type Entry, type Filter } from './filters'
import './filters.css'

/** Kept while the app is open, like the tick boxes beside it. */
export const filter: Filter = { ...ANY }

/** How many of the menus hide games. */
export const narrowed = () => HIDING.filter((key) => filter[key] !== ANY[key]).length

/** `clear` turns off whatever else hides games. */
export function filterMenus(entries: Entry[], changed: () => void, clear: () => void) {
  const row = document.createElement('p')
  row.className = 'narrow'
  const [played, clocks] = [bots(entries), times(entries)]
  // The last game of that kind was deleted.
  if (!played.some(([value]) => value === filter.bot)) filter.bot = ANY.bot
  if (!clocks.includes(filter.time)) filter.time = ANY.time
  const menus = new Map<keyof Filter, HTMLSelectElement>()
  const menu = (key: keyof Filter, label: string, options: string[][]) => {
    const select = document.createElement('select')
    select.setAttribute('aria-label', label)
    select.append(...options.map(([value, text]) => new Option(text, value, false, value === filter[key])))
    select.addEventListener('change', () => {
      filter[key] = select.value
      changed()
    })
    menus.set(key, select)
    row.append(select)
  }
  menu('result', 'Result', RESULTS)
  menu('bot', 'Opponent', [['any', 'Any opponent'], ...played])
  menu('color', 'Your color', COLORS)
  menu('time', 'Clock', [['any', 'Any time'], ...clocks.map((t) => [t, t])])
  menu('sort', 'Order', SORTS)
  const count = document.createElement('p')
  count.className = 'count'
  const number = document.createElement('span')
  number.setAttribute('role', 'status')
  const all = document.createElement('button')
  all.textContent = 'Clear filters'
  all.addEventListener('click', () => {
    for (const key of HIDING) menus.get(key)!.value = filter[key] = ANY[key]
    clear()
    changed()
  })
  count.append(number, all)
  return {
    row,
    counter: count,
    /** Says how many of the games are listed, and whether anything typed or ticked hides some. */
    count(shown: number, hiding: boolean) {
      all.hidden = !hiding
      number.textContent = shown === entries.length ? `${shown} ${shown === 1 ? 'game' : 'games'}` : `${shown} of ${entries.length} games`
    },
  }
}
