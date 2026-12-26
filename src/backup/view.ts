// The Backup part of Settings, and the screen that finishes a restore.
import { ask, open, save } from '@tauri-apps/plugin-dialog'
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs'
import { finishUp } from '../closing'
import { carryOut, collect, damaged, gamesIn, giveUp, parse, prepare, previous, waiting, type Backup } from './backup'

const FILTERS = [{ name: 'Bunker Bishop backup', extensions: ['json'] }]
const count = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'game' : 'games'}`
const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** `playing` says whether a game is on. */
export function mountBackup(root: HTMLElement, playing: () => boolean) {
  const box = document.createElement('section')
  box.className = 'card backup'
  box.innerHTML = `
    <h3>Backup</h3>
    <p class="quiet">Saves your games, reviews, ratings, progress and settings in one file, to be safe or to move to another Mac.</p>
    <div class="pair">
      <button type="button" data-id="back-up">Back up…</button>
      <button type="button" data-id="restore">Restore…</button>
    </div>
    <button type="button" data-id="undo-restore" hidden>Undo last restore</button>
    <p role="status"></p>`
  root.append(box)
  const button = (id: string) => box.querySelector<HTMLButtonElement>(`[data-id="${id}"]`)!
  const say = (text: string) => (box.querySelector('[role=status]')!.textContent = text)

  const on = (id: string, failed: string, act: () => Promise<void>) =>
    button(id).addEventListener('click', async () => {
      const all = box.querySelectorAll('button')
      all.forEach((b) => (b.disabled = true))
      say('')
      try {
        await act()
      } catch (error) {
        say(`${failed}: ${message(error)}.`)
      }
      all.forEach((b) => (b.disabled = false))
    })

  const settle = async () => {
    if (!(await finishUp(20_000))) throw new Error('your latest progress could not be saved first. The disk may be full')
  }
  /** The app starts again to restore, which would interrupt a game. */
  const free = () => {
    if (playing()) throw new Error('finish or resign your current game first')
  }
  async function replace(backup: Backup, question: string) {
    const bad = damaged(backup)
    const warning = bad.length ? `\n\nWarning: ${bad.length === 1 ? 'one file in it is' : `${bad.length} files in it are`} damaged and can’t be read (${bad.slice(0, 3).join(', ')}${bad.length > 3 ? '…' : ''}).` : ''
    if (!(await ask(question + warning, { title: 'Restore', kind: 'warning', okLabel: 'Restore', cancelLabel: 'Cancel' }))) return
    say('Restoring…')
    await settle()
    await prepare(backup)
    location.reload() // it is carried out as the app starts
    await new Promise(() => {})
  }

  on('back-up', 'Could not back up', async () => {
    const path = await save({ filters: FILTERS, defaultPath: `Bunker Bishop backup ${new Date().toLocaleDateString('sv')}.json` })
    if (!path) return
    say('Backing up…')
    await settle()
    const backup = await collect()
    await writeTextFile(path, JSON.stringify(backup))
    say(`Backed up, with ${count(gamesIn(backup))}.`)
  })
  on('restore', 'Could not restore', async () => {
    free()
    const path = await open({ filters: FILTERS, multiple: false, directory: false })
    if (!path) return
    const backup = parse(await readTextFile(path))
    await replace(backup, `Go back to this backup from ${backup.made}, with ${count(gamesIn(backup))}? It replaces everything in the app now. You can undo this in Settings.`)
  })
  on('undo-restore', 'Could not undo', async () => {
    free()
    const backup = await previous()
    if (backup) await replace(backup, `Go back to how things were before the last restore, on ${backup.made}, with ${count(gamesIn(backup))}? It replaces everything in the app now.`)
  })
  previous().then((found) => (button('undo-restore').hidden = !found), () => {})
}

/** Call before anything else. Finishes a restore, then starts the app afresh. */
export async function finishRestore() {
  if (!(await waiting().catch(() => false))) return // also outside the app
  const app = document.getElementById('app')!
  app.textContent = 'Restoring your backup…'
  try {
    await carryOut()
  } catch (error) {
    app.innerHTML = `<div class="page"><h2>The restore is not finished</h2><p></p><p><button class="primary">Try again</button> <button data-id="undo">Go back to how it was</button></p></div>`
    app.querySelector('p')!.textContent = `${message(error)}. The disk may be full.`
    const again = () => location.reload()
    app.querySelector('button')!.addEventListener('click', again)
    app.querySelector('[data-id=undo]')!.addEventListener('click', () => void undo().then(again, again))
    return new Promise<void>(() => {}) // the app must not start on half of it
  }
  location.reload()
  await new Promise(() => {})
}

/** Puts back the copy that was made just before. */
async function undo() {
  const before = await previous()
  if (before) await prepare(before, false)
  else await giveUp()
}
