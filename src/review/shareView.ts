// The window that shows the picture of a review, to save it or copy it.
import { getPref, setPref } from '../prefs'
import type { Card } from './card'
import { drawPicture } from './picture'
import './share.css'

export interface Shared {
  card: (me: string) => Card
  /** One of the players is called "You", so the picture needs a name. */
  mine: boolean
  fen: string
  last?: string
  turned: boolean
  /** False if you cancelled. */
  save: (png: Uint8Array) => Promise<boolean>
}

export function showShare({ card, mine, fen, last, turned, save }: Shared) {
  const box = document.createElement('dialog')
  box.className = 'export share'
  box.innerHTML = `
    <h2>Share picture</h2>
    <img alt="" />
    <label${mine ? '' : ' hidden'}>Your name <input data-id="me" maxlength="24" placeholder="Me" autocomplete="off" /></label>
    <div>
      <button class="primary" data-id="save" disabled>Save</button>
      <button data-id="copy" disabled>Copy</button>
      <button data-id="close">Close</button>
    </div>
    <p role="status"></p>`
  const el = <T extends HTMLElement>(what: string) => box.querySelector<T>(what)!
  const [picture, name, status] = [el<HTMLImageElement>('img'), el<HTMLInputElement>('input'), el('p')]
  const buttons = [el<HTMLButtonElement>('[data-id="save"]'), el<HTMLButtonElement>('[data-id="copy"]')]
  name.value = getPref('picture-name') ?? ''
  let png: Blob | undefined
  let asked = 0
  async function draw() {
    const turn = ++asked
    for (const button of buttons) button.disabled = true
    try {
      const shown = card(name.value.trim() || 'Me')
      const canvas = await drawPicture(shown, fen, last, turned)
      const made = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!made) throw new Error('no picture')
      if (turn !== asked) return // the name changed meanwhile
      png = made
      picture.src = canvas.toDataURL('image/png')
      picture.alt = `${shown.headline}. ${shown.white.name}: accuracy ${shown.white.accuracy}. ${shown.black.name}: accuracy ${shown.black.accuracy}.`
      for (const button of buttons) button.disabled = false
    } catch (error) {
      if (turn === asked) status.textContent = `Could not make the picture: ${error}`
    }
  }
  name.addEventListener('input', () => {
    setPref('picture-name', name.value.trim())
    status.textContent = ''
    void draw()
  })
  buttons[0].addEventListener('click', async () => {
    try {
      status.textContent = (await save(new Uint8Array(await png!.arrayBuffer()))) ? 'Saved.' : ''
    } catch (error) {
      status.textContent = `Could not save: ${error}`
    }
  })
  buttons[1].hidden = typeof ClipboardItem === 'undefined'
  buttons[1].addEventListener('click', () =>
    navigator.clipboard.write([new ClipboardItem({ 'image/png': png! })]).then(
      () => (status.textContent = 'Copied.'),
      () => (status.textContent = 'Could not copy. Save it instead.'),
    ),
  )
  el('[data-id="close"]').addEventListener('click', () => box.close())
  box.addEventListener('close', () => box.remove())
  document.body.append(box)
  box.showModal()
  void draw()
}
