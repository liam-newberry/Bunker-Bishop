// The "Update ready" button, its window, and the Updates part of Settings.
import { invoke } from '@tauri-apps/api/core'
import { check } from '@tauri-apps/plugin-updater'
import { version } from '../../package.json'
import { finishUp, onClosed } from '../closing'
import { today } from '../practice/puzzles'
import { setPref } from '../prefs'
import { createUpdates, installs, looks } from './updates'
import './updates.css'

const why = (error: unknown) => (error instanceof Error ? error.message : String(error)).replace(/\.+$/, '')

const updates = createUpdates((timeout) => check({ timeout }), today, () => document.dispatchEvent(new Event('update')))

/** Looks for an update and shows the button while there is one. It hides during a game: see updates.css. */
export function installUpdates(button: HTMLElement) {
  document.addEventListener('update', () => (button.hidden = !updates.found))
  button.addEventListener('click', offer)
  onClosed(updates.closing)
  void updates.opened()
}

/** What is new, and the choice to update. */
function offer() {
  const update = updates.found
  if (!update) return
  const box = document.createElement('dialog')
  box.className = 'update'
  box.innerHTML = `
    <h2>Update ready</h2>
    <p data-id="which"></p>
    <div class="news"></div>
    <progress max="1" aria-label="Download" hidden></progress>
    <p role="status"></p>
    <div class="choose">
      <button class="primary" data-id="now">Update and restart</button>
      <button data-id="later">Later</button>
    </div>`
  const part = <T extends HTMLElement>(what: string) => box.querySelector<T>(what)!
  const say = (text: string) => (part('[role=status]').textContent = text)
  // As text, never HTML: only the app's own file is signed, not these notes.
  part('[data-id=which]').textContent = `Version ${update.version}. You have ${version}.`
  part('.news').textContent = (update.body?.trim() ?? '').replace(/^[-*] /gm, '• ')
  if (installs()) say('It installs by itself when you close the app, or you can update now.')
  const [now, later, bar] = [part<HTMLButtonElement>('[data-id=now]'), part<HTMLButtonElement>('[data-id=later]'), part<HTMLProgressElement>('progress')]
  const show = () => (bar.value = updates.part)
  document.addEventListener('update', show)

  now.addEventListener('click', async () => {
    now.disabled = true
    let step = 'Could not download the update'
    try {
      if (!updates.loaded) {
        bar.hidden = false
        say('Downloading…')
        await updates.load()
      }
      if (!box.open) return // Later was pressed: it is kept for the next time
      step = 'Could not update'
      later.disabled = true
      bar.hidden = true
      say('Saving your games…')
      if (!(await finishUp(20_000))) throw new Error('your latest progress could not be saved first. The disk may be full')
      say('Installing…')
      await updates.install()
      step = 'Updated, but could not restart. Close the app and open it again'
      await invoke('restart')
    } catch (error) {
      bar.hidden = true
      now.disabled = later.disabled = false
      say(`${step}: ${why(error)}.${step === 'Could not update' ? ' Check that Bunker Bishop is in your Applications folder.' : ''}`)
    }
  })
  later.addEventListener('click', () => box.close())
  box.addEventListener('cancel', (event) => later.disabled && event.preventDefault())
  box.addEventListener('close', () => {
    document.removeEventListener('update', show)
    box.remove()
  })
  document.body.append(box)
  box.showModal()
}

/** `playing` says whether a game is on. */
export function mountUpdates(root: HTMLElement, playing: () => boolean) {
  const card = document.createElement('section')
  card.className = 'card updates'
  card.innerHTML = `
    <h3>Updates</h3>
    <label><input type="checkbox" name="check" /> Check when the app opens</label>
    <label><input type="checkbox" name="install" /> Install updates automatically</label>
    <p class="quiet">Automatic updates download in the background and install when you close the app. Checking contacts GitHub, but your games and stats are never sent.</p>
    <button type="button" data-id="look">Check for updates</button>
    <p role="status"></p>`
  root.append(card)
  const [first, second] = card.querySelectorAll('input')
  const say = (text: string) => (card.querySelector('[role=status]')!.textContent = text)
  const show = () => {
    first.checked = looks()
    second.checked = installs()
    second.disabled = !looks()
  }
  show()
  card.addEventListener('change', (event) => {
    event.stopPropagation() // the page around it saves its own settings
    const box = event.target as HTMLInputElement
    setPref(`update-${box.name}`, box.checked ? 'on' : 'off')
    if (installs()) setPref('update-tried', '') // turned on just now: any version gets a fresh try
    show()
    void updates.fetchQuietly().catch(() => {}) // one may be waiting already
  })
  const look = card.querySelector('button')!
  look.addEventListener('click', async () => {
    look.disabled = true
    say('Checking…')
    try {
      const update = await updates.check()
      const wait = !!update && playing() // a restart would interrupt the game
      say(!update ? `You have the newest version, ${version}.` : `Version ${update.version} is ready.${wait ? ' Finish your game first.' : ''}`)
      if (update && !wait && card.isConnected) offer()
    } catch (error) {
      // The updater's words for when GitHub has nothing at the address, or did not answer properly.
      say(/valid release/i.test(why(error)) ? 'GitHub has no update information right now. Try again later.' : 'Could not check. Are you online?')
    }
    look.disabled = false
  })
}
