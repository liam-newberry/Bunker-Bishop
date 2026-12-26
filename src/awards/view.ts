// The Awards screen, and the note that pops up when you earn one.
import { shortDate } from '../dates'
import { getPref, setPref } from '../prefs'
import type { Award } from './awards'
import './awards.css'

const earned = (a: Award) => a.have >= a.goal
const badge = (a: Award) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${a.icon}"/></svg>`

function card(award: Award) {
  const done = earned(award)
  const box = document.createElement('li')
  box.className = done ? 'award done' : 'award'
  // Names and texts are ours and the rest are numbers; the date comes from a file, so it goes in as text.
  box.innerHTML = `<span class="medal">${badge(award)}</span><div><b>${award.name}</b><p>${award.about}</p><small></small></div>`
  const small = box.querySelector('small')!
  if (done) small.textContent = award.date ? `Earned ${shortDate(award.date)}` : 'Earned'
  else if (award.goal > 1) {
    small.textContent = `${award.have} of ${award.goal}`
    small.insertAdjacentHTML('beforebegin', `<progress max="${award.goal}" value="${award.have}" aria-label="Progress"></progress>`)
  } else small.textContent = 'Not yet'
  return box
}

export function renderAwards(root: HTMLElement, all: Award[]) {
  const page = document.createElement('div')
  page.className = 'page'
  page.innerHTML = `<h2>Awards</h2><p class="quiet">${all.filter(earned).length} of ${all.length} earned. Games you finish against the bot count, except coached ones.</p>`
  const list = document.createElement('ul')
  list.className = 'awards'
  // Earned ones first; otherwise in our own order.
  list.append(...[...all].sort((a, b) => Number(earned(b)) - Number(earned(a))).map(card))
  page.append(list)
  root.append(page)
}

/** The ones earned since the last look, remembered under `key`. The very first look counts as old news. */
export function fresh(all: Award[], key = 'awards'): Award[] {
  const now = all.filter(earned).map((a) => a.name)
  const before = getPref(key)
  // Deleting a game can take an award away; it is not announced twice.
  const known = new Set(before?.split('|') ?? [])
  setPref(key, [...new Set([...known, ...now])].filter(Boolean).join('|'))
  return before === undefined ? [] : all.filter((a) => earned(a) && !known.has(a.name))
}

export function announce(list: Award[], what = 'award') {
  if (!list.length) return
  document.querySelector('.award-note')?.remove()
  const names = list.slice(0, 3).map((a) => a.name).join(', ') + (list.length > 3 ? ` and ${list.length - 3} more` : '')
  const note = document.createElement('div')
  note.className = 'award-note'
  note.setAttribute('role', 'status')
  note.innerHTML = `<span class="medal">${badge(list[0])}</span><div><small>${list.length > 1 ? `${list.length} new ${what}s` : `New ${what}`}</small><b>${names}</b></div>`
  // As a popover it shows above the game-over pop-up. Older systems draw it behind.
  if ('popover' in note) note.popover = 'manual'
  document.body.append(note)
  note.showPopover?.()
  setTimeout(() => note.remove(), 7000)
}
