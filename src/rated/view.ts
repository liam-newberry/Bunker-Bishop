// Your Elo on the Stats screen, and the words for it elsewhere.
import { chart } from '../screens'
import { totals, type Played } from '../stats/stats'
import { CLOCKS, gamesOf, ratingOf, type Ledger } from './rating'
import './rated.css'

/** For example "+10" or "−8". */
export const changeText = (by: number) => (by > 0 ? `+${by}` : by < 0 ? `−${-by}` : '±0')

/** For example "3 won, 1 drawn, 2 lost". */
export function record(games: Played[]) {
  const { wins, draws, losses } = totals(games)
  return games.length ? `${wins} won, ${draws} drawn, ${losses} lost` : 'no rated games yet'
}

/** `charted` names an Elo whose chart is already on the page. */
export function renderRated(place: HTMLElement, ledger?: Ledger, charted?: string) {
  if (!ledger?.games.length) return
  const section = document.createElement('section')
  section.className = 'rated'
  // Numbers and our own words only, so safe as HTML; names are added as text below.
  const part = (clock?: (typeof CLOCKS)[number]) => {
    const games = gamesOf(ledger, clock)
    const name = clock ? `${clock} Elo` : 'Elo before each clock had its own'
    return games.length ? `<h3>${name}: <b>${Number(ratingOf(ledger, clock))}</b></h3><p class="quiet">${record(games)}. Highest: ${Math.max(...games.map((g) => g.rating))}.</p>
      ${name === charted ? '' : chart(games, `Your ${name} after each rated game`)}` : ''
  }
  section.innerHTML = `${[...CLOCKS, undefined].map(part).join('')}
    <table><tr><th>Latest rated games</th><th>Clock</th><th>Their Elo</th><th>Result</th><th>Change</th><th>Your Elo</th></tr></table>`
  const table = section.querySelector('table')!
  for (const g of ledger.games.slice(-8).reverse()) {
    const row = table.insertRow()
    const name = document.createElement('th')
    name.textContent = g.opponent
    row.append(name)
    for (const text of [g.clock ?? '', g.botElo, g.score === 1 ? 'Won' : g.score ? 'Drew' : 'Lost', changeText(g.change), g.rating]) row.insertCell().textContent = String(text)
    row.cells[4].className = g.change > 0 ? 'up' : g.change < 0 ? 'down' : ''
  }
  place.append(section)
}
