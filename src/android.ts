// What a phone needs in place of a window: the back button, and saving when you switch away.
import { exit, onBackButtonPress } from '@tauri-apps/api/app'
import { finishUp } from './closing'

export const android = /Android/.test(navigator.userAgent)

/** What Back closes on this page, nearest first. Nothing means the app itself. */
export function backTarget(page: ParentNode) {
  return (
    page.querySelector<HTMLDialogElement>('dialog[open]') ??
    page.querySelector<HTMLElement>('aside.open [data-id="more"]') ?? // the menu
    page.querySelector<HTMLElement>('.panel [data-id="leave"]') ?? // from a lesson or drill to its list
    page.querySelector<HTMLElement>('nav [data-id="today"]:not([aria-current])')
  )
}

/** Saves, then ends the app. If something can't be saved, you decide. */
export async function leave(end: () => unknown) {
  if (await finishUp()) return end()
  const box = document.createElement('dialog')
  box.innerHTML = `
    <h2>Not everything is saved</h2>
    <p>Your latest progress could not be saved. The phone may be full.</p>
    <form method="dialog"><button class="primary">Stay</button> <button value="leave">Leave anyway</button></form>`
  box.addEventListener('close', () => {
    box.remove()
    if (box.returnValue === 'leave') end()
  })
  document.body.append(box)
  box.showModal()
}

export async function installAndroid() {
  let leaving = false
  // Android may end the app at any time once it is out of sight.
  document.addEventListener('visibilitychange', () => document.hidden && void finishUp())
  await onBackButtonPress(() => {
    const target = backTarget(document)
    if (target instanceof HTMLDialogElement) target.close('')
    else if (target) target.click()
    else if (!leaving) {
      leaving = true
      void leave(() => exit()).finally(() => (leaving = false))
    }
  })
}
