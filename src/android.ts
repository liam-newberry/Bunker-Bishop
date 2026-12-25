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

export async function installAndroid() {
  // Android may end the app at any time once it is out of sight.
  document.addEventListener('visibilitychange', () => document.hidden && void finishUp())
  await onBackButtonPress(() => {
    const target = backTarget(document)
    if (target instanceof HTMLDialogElement) target.close('')
    else if (target) target.click()
    else void finishUp().then(() => exit())
  })
}
