// The Improve screen: what costs you games, and the button that finds out.
import { PLAY_BUTTON } from '../screens'
import { known, byPhase, clockTrouble, THEMES, TIPS, weaknesses, type Studied, type Theme } from './lessons'
import { readBook, type Book } from './store'
import { run, sources, type Source } from './study'
import { due, learned, puzzles, today, type Progress } from '../practice/puzzles'
import { readProgress } from '../practice/store'
import { mountPractice } from '../practice/view'
import { puzzlesFor } from '../plan/plan'
import './improve.css'

const BATCH = 10
const FEW = 5 // games, below which the picture is only a first guess

// Studying carries on while you use the rest of the app, so it lives outside the screen.
let job: AbortController | undefined
let status = ''
let redraw = () => {}
let reload = async () => {}
const say = (text: string) => ((status = text), redraw())

async function start(todo: Source[]) {
  if (job || !todo.length) return
  const mine = (job = new AbortController())
  const problems = await run(todo, mine.signal, (done, share) => {
    if (done && !share) void reload()
    say(`Checking game ${done + 1} of ${todo.length}${share ? `, ${Math.round(share * 100)}%` : ''}…`)
  }).catch((error) => [String(error)])
  job = undefined
  await reload()
  say(problems.length ? `${problems.length} of ${todo.length} games could not be checked: ${problems[0]}` : mine.signal.aborted ? 'Stopped.' : '')
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`
/** Chances lost, in whole wins: 100 points is a sure win turned into a sure loss. */
const cost = (lost: number) => (lost < 95 ? `${Math.max(1, Math.round(lost))}% of a win` : `${(lost / 100).toFixed(1)} wins`)

/** Our own words and numbers only, so this is safe as HTML. `ready` counts the puzzles to do now. */
function report(games: Studied[], ready: (theme: Theme) => number): string {
  const practice = (theme: Theme) =>
    ready(theme) ? `<button data-theme="${theme}" aria-label="Practice: ${THEMES[theme]}">Practice ${ready(theme)}</button>` : `<button data-puzzles="${puzzlesFor(theme)}" aria-label="Puzzles for: ${THEMES[theme]}">Puzzles</button>`
  const weak = weaknesses(games)
  if (!weak.length) return '<p>These games are checked, and nothing in them cost you much. Check a few more, or play stronger bots.</p>'
  // A named weakness is easier to work on than "quieter mistakes", even when those cost more.
  const worst = weak.find((w) => w.theme !== 'quiet') ?? weak[0]
  const top = weak[0].lost
  const phases = byPhase(games)
  const rated = phases.filter((p) => p.perMove !== undefined)
  const hardest = [...rated].sort((a, b) => b.perMove! - a.perMove!)[0]
  const clock = clockTrouble(games)
  const most = Math.max(...rated.map((p) => p.perMove!), 0.01)
  return `
    <section class="worst">
      <small>Work on this first</small>
      <h3>${THEMES[worst.theme]}</h3>
      <p>${plural(worst.count, 'time')} in ${plural(games.length, 'game')}, costing about ${cost(worst.lost)}.</p>
      <p class="tip">${TIPS[worst.theme]}</p>
    </section>
    ${games.length < FEW ? '<p class="quiet">This is a first guess. Check more games for a clearer picture.</p>' : ''}
    <h3>What costs you games</h3>
    <p class="quiet">Each mistake lowers your chance of winning. Those drops are added up here: 100% makes one whole win.</p>
    <ul class="bars">${weak
      .map((w) => `<li><b>${THEMES[w.theme]}</b><span>${plural(w.count, 'time')}, about ${cost(w.lost)}</span>${practice(w.theme)}<i style="--share:${(w.lost / top) * 100}%"></i></li>`)
      .join('')}</ul>
    <h3>Where in the game</h3>
    <ul class="bars">${phases
      .map((p) =>
        p.perMove === undefined
          ? `<li><b>${label(p.phase)}</b><span>Too few moves yet</span><i style="--share:0%"></i></li>`
          : `<li><b>${label(p.phase)}</b><span>${p.perMove.toFixed(1)}% lost per move, over ${p.moves} moves</span><i style="--share:${(p.perMove / most) * 100}%"></i></li>`,
      )
      .join('')}</ul>
    ${rated.length > 1 ? `<p class="quiet">Your ${hardest.phase} needs the most work, move for move.</p>` : ''}
    ${clock
      ? `<h3>Short of time</h3><p>With under a tenth of your clock left, ${percent(clock.low)} of your moves were mistakes. With more time it was ${percent(clock.calm)}.</p>`
      : ''}`
}
const percent = (share: number) => `${Math.round(share * 100)}%`
const label = (phase: string) => phase[0].toUpperCase() + phase.slice(1)

/** `themed` opens puzzles of a theme, for when none of your own are ready. */
export function mountImprove(root: HTMLElement, themed: (theme: string) => void): () => void {
  let left = false
  let all: Source[] = []
  let book: Book = {}
  let loaded = false
  let progress: Progress = {}
  let closePractice: (() => void) | undefined
  root.innerHTML = `
    <div class="page improve">
      <h2>Improve</h2>
      <p class="quiet" data-id="about"></p>
      <div class="bar">
        <button class="primary" data-id="check" hidden></button>
        <span role="status"></span>
        <button data-id="halt" hidden>Stop</button>
      </div>
      <div class="practise" data-id="practise" hidden><p></p><button class="primary">Practice your mistakes</button></div>
      <div data-id="report"></div>
    </div>`
  const el = <T extends HTMLElement>(id: string) => root.querySelector<T>(`[data-id="${id}"]`)!
  const todo = () => all.filter((s) => !book[s.key] || book[s.key].old).slice(0, BATCH)

  redraw = () => {
    if (left || closePractice) return
    root.querySelector('[role=status]')!.textContent = status
    const next = todo().length
    const check = el<HTMLButtonElement>('check')
    check.hidden = !next
    check.disabled = !!job
    check.textContent = next === 1 ? 'Check 1 more game' : `Check ${next} ${Object.keys(book).length ? 'more ' : ''}games`
    el('halt').hidden = !job
  }
  reload = async () => {
    const [found, kept, went] = await Promise.all([sources(), readBook(), readProgress()])
    if (left || closePractice) return
    progress = went
    all = found
    book = known(all, kept)
    loaded = true
    const done = all.flatMap((s) => (book[s.key] ? [book[s.key]] : []))
    el('about').textContent = !all.length
      ? 'Play the bot, or add your username in My games, Online games. Then come back to see what costs you the most.'
      : done.length
        ? `From ${done.length} of your ${plural(all.length, 'game')}, newest first.`
        : 'Finds what your mistakes have in common. Each game takes up to half a minute, and you can keep using the app.'
    el('report').innerHTML = done.length ? report(done, (theme) => ready(theme).length) : all.length ? '' : PLAY_BUTTON
    drawPractice()
    redraw()
  }
  /** Puzzles from the games still here. */
  const mine = () => puzzles(Object.fromEntries(all.flatMap((s) => (book[s.key] ? [[s.key, book[s.key]]] : []))))
  /** Those to do now, of every kind or of one. */
  const ready = (theme?: Theme) => due(mine().filter((p) => !theme || p.theme === theme), progress, today())
  function drawPractice() {
    const list = mine()
    const waiting = ready().length
    const known = learned(list, progress)
    el('practise').hidden = !list.length
    el('practise').querySelector('p')!.textContent =
      (waiting ? `${plural(waiting, 'position')} from your own games, ready to try again.` : 'All done for today. Solved positions come back later.') + (known ? ` ${known} learned.` : '')
    el('practise').querySelector('button')!.hidden = !waiting
  }
  function practise(theme?: Theme) {
    const list = ready(theme)
    if (!list.length) return
    closePractice = mountPractice(root, list, () => {
      closePractice?.()
      left = true
      inner = mountImprove(root, themed)
    })
  }
  el('practise').querySelector('button')!.addEventListener('click', () => practise())
  el('report').addEventListener('click', (event) => {
    const { theme, puzzles: other } = (event.target as HTMLElement).dataset
    if (other) themed(other)
    if (theme) practise(theme as Theme)
  })
  let inner: (() => void) | undefined
  el('check').addEventListener('click', () => loaded && void start(todo()))
  el('halt').addEventListener('click', () => job?.abort())
  redraw()
  reload().catch((error) => say(`Could not read your games: ${error instanceof Error ? error.message : error}`))
  return () => {
    if (inner) return inner()
    closePractice?.()
    left = true
    if (!job) status = ''
  }
}
