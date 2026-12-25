// The coach's face, speech bubble and voice.
import { getPref, setPref } from '../prefs'
import './coach.css'

/** The app's own bishop mark. */
const FACE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21h12M8 18h8M9 18c-4-4-2-9 3-13 5 4 7 9 3 13M12 5V3M10.5 12.5l3-3"/></svg>'

export const bubbleHtml = `
  <div class="coach-row">
    <span class="coach-face">${FACE}</span>
    <div class="bubble" role="status"></div>
  </div>
  <label class="check"${globalThis.speechSynthesis ? '' : ' hidden'}><input type="checkbox" data-id="speak" /> Read aloud</label>`

/** The computer's own voices only: online ones would break the offline promise. */
function say(text: string) {
  const speech = globalThis.speechSynthesis
  if (!speech) return
  speech.cancel()
  if (getPref('speak') !== 'on' || !text) return
  const voices = speech.getVoices().filter((v) => v.localService && v.lang.startsWith('en'))
  // The list fills in shortly after it is first asked for.
  if (!voices.length) return speech.addEventListener('voiceschanged', () => say(text), { once: true })
  const voice = voices.find((v) => v.name === 'Samantha') ?? voices.find((v) => v.default) ?? voices[0]
  if (!voice) return
  const words = new SpeechSynthesisUtterance(text)
  words.voice = voice
  speech.speak(words)
}

export function mountBubble(root: HTMLElement) {
  globalThis.speechSynthesis?.getVoices() // ask early, so they are there when needed
  const bubble = root.querySelector<HTMLElement>('.bubble')!
  const box = root.querySelector<HTMLInputElement>('[data-id="speak"]')!
  box.checked = getPref('speak') === 'on'
  box.addEventListener('change', () => {
    setPref('speak', box.checked ? 'on' : 'off')
    say(bubble.textContent ?? '')
  })
  let shown = ''
  return {
    /** Each string is a paragraph. Only new words are read out. */
    show(...paragraphs: string[]) {
      const texts = paragraphs.filter(Boolean)
      const all = texts.join(' ')
      if (all === shown) return
      // Read what changed, not the whole bubble again.
      const fresh = texts.filter((t) => !shown.includes(t)).join(' ')
      shown = all
      bubble.replaceChildren(
        ...texts.map((t) => {
          const p = document.createElement('p')
          p.textContent = t
          return p
        }),
      )
      if (!root.hidden && root.offsetParent) say(fresh)
    },
    hush: () => globalThis.speechSynthesis?.cancel(),
  }
}
