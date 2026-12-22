// "Match me": keeps the bot's rating level with your own estimate, until you move the slider.
import { getPref, setPref } from '../prefs'
import './match.css'

/** Adds the button to the new-game form. `rating` is your estimate, or nothing before your first game. */
export function mountMatch(form: HTMLElement, rating: () => Promise<number | undefined>) {
  const slider = form.querySelector<HTMLInputElement>('[name="elo"]')!
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'match'
  button.textContent = 'Match me'
  button.hidden = true
  const label = slider.closest('label')!
  label.before(button)

  let on = getPref('match') === 'on'
  let mine: number | undefined
  let asked = 0

  function paint() {
    button.hidden = mine === undefined
    button.setAttribute('aria-pressed', String(on))
    button.title = `Your estimated rating is ${mine}`
  }
  function follow() {
    if (!on || mine === undefined) return
    slider.value = String(mine) // the slider rounds it and keeps it in range
    // The form updates its own number. Not from the slider itself: that means you moved it.
    form.dispatchEvent(new Event('input'))
  }
  function set(next: boolean) {
    on = next
    setPref('match', on ? 'on' : 'off')
    paint()
    follow()
  }

  button.addEventListener('click', () => set(!on))
  slider.addEventListener('input', () => on && set(false))

  async function refresh() {
    const turn = ++asked
    const found = await rating().catch(() => undefined)
    if (turn !== asked) return
    mine = found
    paint()
    follow()
  }
  void refresh()
  return { refresh }
}
