// The Online games screen: accounts, downloads and the games to review.
import { ask } from '@tauri-apps/plugin-dialog'
import type { GameRecord } from '../types'
import { getter, offline, OFFLINE } from './get'
import { onlineKey } from '../improve/study'
import { download, playedBy, sideOf, SITES, toRecord, validUser, type Account, type Month, type OnlineGame, type Site } from './sites'
import { keepMonth, listAccounts, readGames, removeAccount, same, setAccount } from './store'
import './online.css'

const PAGE = 100 // rows shown at a time

// A download carries on while you use the rest of the app, so it lives outside the screen.
let job: AbortController | undefined
let status = ''
let failed = false
let redraw = () => {}
let reload = async () => {}

const say = (text: string, bad = false) => {
  status = text
  failed = bad
  redraw()
}
const message = (error: unknown) => (error instanceof Error ? error.message : String(error))
const monthName = (month: Month) => new Date(`${month}-15T00:00:00Z`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
const count = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'game' : 'games'}`

/** One account after another; one failing doesn't stop the rest. */
async function run(accounts: Account[], kind: 'new' | 'older') {
  if (job) return
  if (offline()) return say(OFFLINE, true)
  const mine = (job = new AbortController())
  const problems: string[] = []
  let added = 0
  for (const account of accounts) {
    const site = SITES[account.site]
    let had: number | undefined
    say(`${site}: looking for games…`)
    try {
      const here = await readGames(account)
      had = here.length
      const done = await download(
        account,
        kind,
        getter(site, mine.signal),
        async (now, month, games) => {
          await keepMonth(now, month, games)
          await reload()
        },
        (month, n) => say(`${site}: getting ${monthName(month)}${n ? `, ${count(n)} so far` : ''}…`),
        new Set(here.map((g) => g.id)),
      )
      await setAccount(done)
    } catch (error) {
      if (!mine.signal.aborted) problems.push(accounts.length > 1 ? `${account.user}: ${message(error)}` : message(error))
    }
    if (had !== undefined) added += (await readGames(account).catch(() => [])).length - had
    if (mine.signal.aborted || (problems.length && offline())) break
  }
  job = undefined
  await reload().catch((error) => problems.push(message(error)))
  const got = added > 0 ? `${count(added)} added.` : ''
  if (problems.length) say([got, ...problems].filter(Boolean).join(' '), true)
  else if (mine.signal.aborted) say(`Stopped. ${got}`)
  else say(got || (kind === 'older' ? 'No older games.' : 'No new games.'))
}

export function mountOnline(root: HTMLElement, open: (game: GameRecord, site: Account['site'], key?: string) => void) {
  let left = false
  let accounts: Account[] = []
  let games: { game: OnlineGame; account: Account }[] = []
  let loaded = false
  let limit = PAGE

  const page = document.createElement('div')
  page.className = 'page online'
  page.innerHTML = `
    <h2>Online games</h2>
    <p class="quiet">Download your public games and review them for free. No password needed. Only the username is sent.</p>
    <form>
      <select name="site" aria-label="Site">${Object.entries(SITES).map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select>
      <input class="search" name="user" placeholder="Username" aria-label="Username" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="30" />
      <button data-id="add">Add</button>
    </form>
    <div class="accounts"></div>
    <div class="bar" hidden>
      <button class="primary" data-id="refresh">Refresh</button>
      <span role="status"></span>
      <button data-id="stop" hidden>Stop</button>
    </div>`
  const search = document.createElement('input')
  search.type = 'search'
  search.className = 'search'
  search.placeholder = 'Search: player, opening, speed, result or date'
  search.setAttribute('aria-label', 'Search online games')
  const list = document.createElement('ul')
  const more = document.createElement('button')
  more.textContent = 'Show more'
  root.append(page, search, list, more)
  const find = <T extends HTMLElement>(selector: string) => page.querySelector<T>(selector)!
  const form = find<HTMLFormElement>('form')
  const name = form.elements.namedItem('user') as HTMLInputElement

  /** textContent, never HTML: the words come from the internet. */
  const part = (tag: string, text: string, className = '') => {
    const node = document.createElement(tag)
    node.textContent = text
    node.className = className
    return node
  }
  const button = (text: string, act: () => unknown, label = text) => {
    const node = part('button', text) as HTMLButtonElement
    node.setAttribute('aria-label', label)
    node.disabled = !!job
    node.addEventListener('click', act)
    return node
  }

  function drawBar() {
    find('.bar').hidden = !accounts.length && !status
    const refresh = find<HTMLButtonElement>('[data-id=refresh]')
    refresh.hidden = !accounts.length
    refresh.disabled = !!job
    find<HTMLButtonElement>('[data-id=add]').disabled = !!job
    find('[data-id=stop]').hidden = !job
    const line = find('[role=status]')
    line.textContent = status
    line.classList.toggle('bad', failed)
    for (const b of page.querySelectorAll<HTMLButtonElement>('.accounts button')) b.disabled = !!job
  }

  function drawAccounts() {
    find('.accounts').replaceChildren(
      ...accounts.map((account) => {
        const row = part('div', '', 'account')
        const mine = games.filter((g) => g.account === account).length
        const about = [
          SITES[account.site],
          count(mine),
          account.oldest && `back to ${monthName(account.oldest)}${account.complete ? ' (all of them)' : ''}`,
          account.refreshed && `refreshed ${new Date(account.refreshed).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`,
        ]
        const words = part('div', '')
        words.append(part('b', account.user), part('small', about.filter(Boolean).join('  ·  ')))
        row.append(words)
        if (account.oldest && !account.complete) row.append(button('Get older games', () => run([account], 'older'), `Get older games of ${account.user}`))
        const bin = button('Remove', async () => {
          if (!(await ask(`Remove ${account.user} and the ${count(mine)} downloaded here? They stay on ${SITES[account.site]}.`, { title: 'Remove account', kind: 'warning' })) || job) return
          try {
            await removeAccount(account)
            say('')
          } catch (error) {
            say(`Could not remove the account: ${message(error)}`, true)
          }
          await reload()
        }, `Remove ${account.user}`)
        bin.classList.add('risky')
        row.append(bin)
        return row
      }),
    )
  }

  function drawGames() {
    const words = search.value.trim().toLowerCase().split(/\s+/)
    const found = games.filter(({ game: g }) => {
      const text = `${g.white} ${g.black} ${g.opening} ${g.speed} ${g.result} ${day(g.at)}`.toLowerCase()
      return words.every((word) => text.includes(word))
    })
    search.hidden = !games.length
    more.hidden = found.length <= limit
    list.replaceChildren(
      ...found.slice(0, limit).map(({ game: g, account }) => {
        const side = sideOf(g, account.user)
        const [other, elo, my] = side === 'white' ? [g.black, g.blackElo, g.whiteElo] : [g.white, g.whiteElo, g.blackElo]
        const item = document.createElement('li')
        item.dataset.result = g.result === '1/2-1/2' ? 'draw' : g.result === '*' ? 'none' : (g.result === '1-0') === (side === 'white') ? 'win' : 'loss'
        const row = button('', () => {
          try {
            const mine = playedBy(g, account.user)
            open(toRecord(g, account.user), account.site, mine && onlineKey(account, g, mine))
          } catch (error) {
            say(`Could not open that game: ${message(error)}`, true)
          }
        }, '')
        row.removeAttribute('aria-label')
        row.disabled = false
        row.className = 'open'
        const head = part('span', '', 'head')
        head.append(part('b', `You${my ? ` (${my})` : ''} vs ${other}${elo ? ` (${elo})` : ''}`))
        const speed = g.speed.charAt(0).toUpperCase() + g.speed.slice(1)
        row.append(head, part('span', [SITES[account.site], speed, `as ${side === 'white' ? 'White' : 'Black'}`, g.opening, day(g.at)].filter(Boolean).join('  ·  '), 'meta'))
        item.append(row)
        return item
      }),
    )
    if (!found.length && loaded && accounts.length) list.textContent = games.length ? 'No games match.' : 'No games downloaded yet.'
  }
  const day = (at: number) => new Date(at).toLocaleDateString(undefined, { dateStyle: 'medium' })

  redraw = () => left || drawBar()
  reload = async () => {
    const all = await listAccounts()
    const each = await Promise.all(all.map(async (account) => (await readGames(account)).map((game) => ({ game, account }))))
    if (left) return
    accounts = all
    games = each.flat().sort((a, b) => b.game.at - a.game.at)
    loaded = true
    drawAccounts()
    drawGames()
    drawBar()
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (job) return
    const user = name.value.trim().replace(/^@/, '')
    const account: Account = { site: (form.elements.namedItem('site') as HTMLSelectElement).value as Site, user }
    if (!validUser(user)) return say('Enter a username: letters, numbers, - and _.', true)
    if (accounts.some((a) => same(a, account))) return say(`${user} is already here. Press Refresh for new games.`, true)
    name.value = ''
    void run([account], 'new').then(() => {
      // Keep what was typed if nothing came of it, such as a typo or no connection.
      if (failed && !accounts.some((a) => same(a, account))) name.value = user
    })
  })
  find('[data-id=refresh]').addEventListener('click', () => run(accounts, 'new'))
  find('[data-id=stop]').addEventListener('click', () => job?.abort())
  search.addEventListener('input', () => ((limit = PAGE), drawGames()))
  more.addEventListener('click', () => ((limit += PAGE), drawGames()))
  drawBar()
  drawGames()
  reload().catch((error) => say(`Could not read the downloaded games: ${message(error)}`, true))
  return () => {
    left = true
    if (!job) status = ''
  }
}
