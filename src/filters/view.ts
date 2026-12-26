// The three menus behind Filter on the saved-games list, and the count of games.
import { ANY, bots, RESULTS, SORTS, type Entry, type Filter } from './filters'
import './filters.css'

/** Kept while the app is open, like the tick boxes beside it. */
export const filter: Filter = { ...ANY }

export function filterMenus(entries: Entry[], changed: () => void) {
  const row = document.createElement('p')
  row.className = 'narrow'
  const played = bots(entries)
  if (filter.bot !== 'any' && !played.includes(filter.bot)) filter.bot = 'any' // its last game was deleted
  const menu = (key: keyof Filter, label: string, options: string[][]) => {
    const select = document.createElement('select')
    select.setAttribute('aria-label', label)
    select.append(...options.map(([value, text]) => new Option(text, value, false, value === filter[key])))
    select.addEventListener('change', () => {
      filter[key] = select.value
      changed()
    })
    row.append(select)
  }
  menu('result', 'Result', RESULTS)
  menu('bot', 'Opponent', [['any', 'Any bot'], ...played.map((elo) => [elo, `Bot ${elo}`])])
  menu('sort', 'Order', SORTS)
  const count = document.createElement('p')
  count.className = 'count'
  return {
    row,
    counter: count,
    /** Says how many of the games are listed. */
    count: (shown: number) => (count.textContent = shown === entries.length ? `${shown} ${shown === 1 ? 'game' : 'games'}` : `${shown} of ${entries.length} games`),
  }
}
