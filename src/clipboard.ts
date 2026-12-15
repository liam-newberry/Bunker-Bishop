/** Puts text on the clipboard, with an older fallback for web views that refuse. */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const box = document.createElement('textarea')
    box.value = text
    // Inside an open pop-up if there is one: the rest of the page can't be selected then.
    ;(document.querySelector('dialog[open]') ?? document.body).append(box)
    box.select()
    const ok = document.execCommand('copy')
    box.remove()
    if (!ok) throw new Error('Could not copy')
  }
}
