// Your Elo on the Stats screen, and the words for it elsewhere.
import { chart } from '../screens'
import { totals } from '../stats/stats'
import type { Ledger } from './rating'
import './rated.css'

/** For example "+10" or "−8". */
export const changeText = (by: number) => (by > 0 ? `+${by}` : by < 0 ? `−${-by}` : '±0')

/** For example "3 won, 1 drawn, 2 lost". */
export function record({ games }: Ledger) {
  const { wins, draws, losses } = totals(games)
  return games.length ? `${wins} won, ${draws} drawn, ${losses} lost` : 'No rated games yet'
}

export function renderRated(page: HTMLElement, ledger?: Ledger) {
  if (!ledger?.games.length) return
  const { games, rating } = ledger
  const section = document.createElement('section')
  section.className = 'rated'
  // Numbers and our own words only, so safe as HTML; names are added as text below.
  section.innerHTML = `<h3>Rated Elo: <b>${Number(rating)}</b></h3><p class="quiet">${record(ledger)}. Highest: ${Math.max(...games.map((g) => g.rating))}.</p>
    ${chart(games, 'Your Elo after each rated game')}
    <table><tr><th>Latest rated games</th><th>Their Elo</th><th>Result</th><th>Change</th><th>Your Elo</th></tr></table>`
  const table = section.querySelector('table')!
  for (const g of games.slice(-8).reverse()) {
    const row = table.insertRow()
    const name = document.createElement('th')
    name.textContent = g.opponent
    row.append(name)
    for (const text of [g.botElo, g.score === 1 ? 'Won' : g.score ? 'Drew' : 'Lost', changeText(g.change), g.rating]) row.insertCell().textContent = String(text)
    row.cells[3].className = g.change > 0 ? 'up' : g.change < 0 ? 'down' : ''
  }
  page.querySelector('h2')!.after(section)
}
