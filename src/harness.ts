import { invoke } from '@tauri-apps/api/core'
const q = (s: string) => document.querySelector<HTMLElement>(s)!
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const errors: string[] = []
addEventListener('error', (e) => errors.push(String(e.message)))
async function run() {
  await wait(1500)
  document.querySelector<HTMLButtonElement>('.guide button')?.click()
  q('nav [data-id="settings"]').click(); await wait(400)
  const out: string[] = []
  const pick = async (n: string, v: string) => { (q(`input[name="${n}"][value="${v}"]`) as HTMLInputElement).click(); await wait(250) }
  const image = () => getComputedStyle(q('.sample piece')).backgroundImage.slice(30, 90)
  const state = () => `${JSON.stringify(document.body.dataset)} bg ${getComputedStyle(document.body).backgroundColor} gold ${getComputedStyle(document.body).getPropertyValue('--gold')} board ${getComputedStyle(q('.game cg-board')).backgroundImage.slice(0, 30)}`
  out.push(state(), image())
  await pick('mode', 'Light'); await pick('accent', 'Orchid'); await pick('board', 'Wood'); await pick('pieces', 'Sharp')
  out.push(state(), image())
  await pick('pieces', 'Rounded'); out.push(image())
  const s = q('.screen'); out.push(`screen ${s.scrollHeight}/${s.clientHeight}`)
  await pick('mode', 'Dark'); await pick('accent', 'Gold'); await pick('board', 'Brown'); await pick('pieces', 'Classic')
  out.push(state(), image())
  await invoke('report', { text: `${out.join('\n')}\nerrors ${errors}\nDONE` })
}
void run().catch((e) => invoke('report', { text: `FAIL ${e} DONE` }))
