// The Improve screen: what costs you games, and the button that finds out.
import { PLAY_BUTTON } from '../screens'
import { known, byPhase, changes, clockTrouble, fair, NEED, THEMES, TIPS, turnOf, weaknesses, type Studied, type Theme } from './lessons'
import { readBook, type Book } from './store'
import { run, sources, type Source } from './study'
import { due, isLearned, learned, puzzles, repeats, today, type Progress, type Puzzle } from '../practice/puzzles'
import { readProgress } from '../practice/store'
import { mountPractice } from '../practice/view'
import { puzzlesFor, RECENT, worstOf, type Plan, type Step } from '../plan/plan'
import { steps } from '../plan/view'
import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import { lineSan } from '../review/explain'
import './improve.css'

const BATCH = 10
const HABITS = 3 // mistakes you repeat, shown at once
const FEW = 5 // games, below which the picture is only a first guess

// Studying carries on while you use the rest of the app, so it lives outside the screen.
let job: AbortController | undefined
/** Whether games are being checked now. */
export const checking = () => !!job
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
/** What a mistake took off your chance of winning. */
const cost = (lost: number) => `${Math.max(1, Math.round(lost))}%`

/** What to work on. While there is a plan it is the plan's, so this and the Today screen say the same. */
function focus(games: Studied[], plan?: Plan | null) {
  const worst = worstOf(games) // none, if the latest games went well
  const recent = Math.min(games.length, RECENT)
  if (!plan && !worst)
    return `<section class="worst">
      <small>Lately</small>
      <h3>Nothing to fix</h3>
      <p>No mistake in your last ${plural(recent, 'game')} cost you much. Try stronger bots.</p>
    </section>`
  if (!plan)
    return `<section class="worst">
      <small>Work on this first</small>
      <h3>${THEMES[worst.theme]}</h3>
      <p>${plural(worst.count, 'time')} in ${recent < games.length ? 'your last ' : ''}${plural(recent, 'game')}. Each one lowered your chance of winning by about ${cost(worst.lost / worst.count)}.</p>
      <p class="tip">${TIPS[worst.theme]}</p>
    </section>`
  const next = steps(plan).find((s) => !s.done)
  return `<section class="worst">
      <small>What you are working on this week</small>
      <h3>${THEMES[plan.theme]}</h3>
      <p>${plural(plan.count, 'time')} in the ${plural(plan.games, 'game')} your plan was made from.</p>
      <p class="tip">${TIPS[plan.theme]}</p>
      ${next ? `<p class="next"><span>Next: ${next.name}</span><button class="primary" data-step="${next.id}">${next.button}</button></p>` : '<p>This week’s plan is done. A new one comes on Monday.</p>'}
      ${!worst || worst.theme === plan.theme ? '' : `<p class="tip">Lately this costs you more: ${THEMES[worst.theme].toLowerCase()}.${next ? ' Your plan stays the same until Monday.' : ''}</p>`}
    </section>`
}

const HARDER = 150 // rating points, for a word about it
/** Whether you make fewer mistakes than you did. */
function better(games: Studied[], plan?: Plan | null) {
  const found = changes(games)
  const title = '<h3>Are you getting better?</h3>'
  if (!found) {
    const checked = fair(games).length
    return `${title}<p class="quiet">Too early to tell. ${checked < NEED * 2 ? `This needs ${NEED * 2} checked games, and you have ${checked}.` : 'Your games were too short to compare.'}</p>`
  }
  const { span, all, themes, harder } = found
  const said = { fewer: 'You make fewer mistakes than before.', more: 'You make more mistakes than before.', unclear: 'No clear change yet. The difference could be luck.' }
  if (!all.now && !all.before) return `${title}<p><b>No costly mistakes in your last ${span * 2} checked games.</b></p>`
  // The kinds that changed, and the one you are working on.
  const shown = themes.filter((t) => t.trend !== 'unclear' || t.theme === plan?.theme)
  return `${title}
    <p><b>${said[all.trend]}</b></p>
    <p class="quiet">In every 100 moves: ${all.now.toFixed(1)} mistakes in your last ${span} checked games, ${all.before.toFixed(1)} in the ${span} before.${
      Math.abs(harder) >= HARDER ? ` Your opponents were about ${Math.abs(Math.round(harder / 10) * 10)} points ${harder > 0 ? 'stronger, which makes mistakes more likely' : 'weaker, which makes mistakes less likely'}.` : ''}</p>
    ${shown.length ? `<ul class="changes">${shown.map((t) => `<li><b>${THEMES[t.theme]}</b><span>${t.before.toFixed(1)} before, ${t.now.toFixed(1)} now</span><em class="${t.trend}">${{ fewer: 'Fewer', more: 'More', unclear: 'Not clear yet' }[t.trend]}</em></li>`).join('')}</ul>` : ''}`
}

/** The mistakes you repeat. `drawBoards` puts the positions in. */
const habitList = (habits: Puzzle[], progress: Progress) =>
  !habits.length ? '' : `<h3>Mistakes you repeat</h3>
    <p class="quiet">The same move, in the same position, in game after game.</p>
    <ul class="rows habits">${habits.map((p, i) => { // by number, as the names of downloaded games are not ours
      const wait = (progress[p.id]?.due ?? 0) - today()
      return `<li><div class="small-board" data-board="${i}" aria-hidden="true"></div>
        <div><b>${lineSan(p.fen, [p.uci])[0]} on move ${p.fen.split(' ')[5]}</b><p>Played in ${p.times} games, last ${p.ago ? `${plural(p.ago, 'game')} ago` : 'in your newest one'}. It lowers your chance of winning by about ${cost(p.lost)} each time.</p></div>
        ${wait > 0 ? `<span>Practiced. Back ${wait === 1 ? 'tomorrow' : `in ${wait} days`}.</span>` : `<button data-habit="${i}" aria-label="Practice ${lineSan(p.fen, [p.uci])[0]} on move ${p.fen.split(' ')[5]}">Practice</button>`}</li>`
    }).join('')}</ul>`

/** Our own words and numbers only, so this is safe as HTML. `ready` counts the puzzles to do now. */
function report(games: Studied[], ready: (theme: Theme) => number, repeated: string, plan?: Plan | null): string {
  const practice = (theme: Theme) =>
    ready(theme) ? `<button data-theme="${theme}" aria-label="Practice: ${THEMES[theme]}">Practice ${ready(theme)}</button>` : `<button data-puzzles="${puzzlesFor(theme)}" aria-label="Puzzles for: ${THEMES[theme]}">Puzzles</button>`
  const weak = weaknesses(games)
  if (!weak.length) return `<p>These games are checked, and nothing in them cost you much. Check a few more, or play stronger bots.</p>${better(games, plan)}`
  const top = weak[0].lost
  const phases = byPhase(games)
  const rated = phases.filter((p) => p.perMove !== undefined)
  const hardest = [...rated].sort((a, b) => b.perMove! - a.perMove!)[0]
  const clock = clockTrouble(games)
  const most = Math.max(...rated.map((p) => p.perMove!), 0.01)
  return `
    ${focus(games, plan)}
    ${games.length < FEW ? '<p class="quiet">This is a first guess. Check more games for a clearer picture.</p>' : ''}
    ${repeated}
    ${better(games, plan)}
    <h3>What costs you games</h3>
    <p class="quiet">Every mistake lowers your chance of winning. The longer the bar, the more this kind took in all.</p>
    <ul class="bars">${weak
      .map((w) => `<li><b>${THEMES[w.theme]}</b><span>${plural(w.count, 'time')}, about ${cost(w.lost / w.count)} each</span>${practice(w.theme)}<i style="--share:${(w.lost / top) * 100}%"></i></li>`)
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

/** This week's plan, made if there is none yet, and how to open a step of it. */
interface Planner { of(studied: Studied[]): Promise<Plan | undefined | null>; open(plan: Plan, step: Step): void }

/** `themed` opens puzzles of a theme, for when none of your own are ready. */
export function mountImprove(root: HTMLElement, themed: (theme: string) => void, planner: Planner): () => void {
  let plan: Plan | undefined | null
  let left = false
  let all: Source[] = []
  let book: Book = {}
  let loaded = false
  let progress: Progress = {}
  let closePractice: (() => void) | undefined
  let boards: { destroy(): void }[] = []
  let listed: Puzzle[] = [] // the repeated mistakes on screen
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
    plan = await planner.of(job ? [] : done) // not made from half the games while the rest are being checked
    if (left || closePractice) return
    el('about').textContent = !all.length
      ? 'Play a game without the coach, then see here what costs you the most. (With the coach, hints hide your mistakes.) You can also add your Chess.com or Lichess games under My games, Online games.'
      : done.length
        ? `From ${done.length} of your ${plural(all.length, 'game')}, newest first.`
        : 'Finds what your mistakes have in common. Each game takes up to half a minute, and you can keep using the app.'
    listed = habits()
    el('report').innerHTML = done.length ? report(done, (theme) => (others(theme) ? ready(theme).length : 0), habitList(listed, progress), plan) : all.length ? '' : PLAY_BUTTON
    drawBoards()
    // One thing stands out: the plan's next step, while there is one.
    const busy = !!el('report').querySelector('.next')
    for (const button of [el('check'), el('practise').querySelector('button')!]) button.classList.toggle('primary', !busy)
    drawPractice()
    redraw()
  }
  /** Puzzles from the games still here. */
  const mine = () => puzzles(Object.fromEntries(all.flatMap((s) => (book[s.key] ? [[s.key, book[s.key]]] : []))), progress)
  /** Those to do now, of every kind or of one. */
  const ready = (theme?: Theme) => due(mine().filter((p) => !theme || p.theme === theme), progress, today())
  /** Whether there is more to practice than the repeated mistakes, which have their own buttons. */
  const others = (theme?: Theme) => ready(theme).some((p) => !listed.some((l) => l.id === p.id))
  /** Mistakes you repeat, but for those you have learned since. */
  const habits = () => repeats(mine()).filter((p) => !isLearned(p, progress) || progress[p.id].due <= today()).slice(0, HABITS)
  function drawBoards() {
    for (const board of boards) board.destroy()
    boards = listed.map((p, i) =>
      Chessground(el('report').querySelector<HTMLElement>(`[data-board="${i}"]`)!, {
        viewOnly: true, coordinates: false, fen: p.fen, orientation: turnOf(p.fen),
        drawable: { autoShapes: [{ orig: p.uci.slice(0, 2) as Key, dest: p.uci.slice(2, 4) as Key, brush: 'red' }] },
      }))
  }
  function drawPractice() {
    const list = mine()
    const waiting = ready().length
    const known = learned(list, progress)
    el('practise').hidden = !list.length || (waiting > 0 && !others())
    el('practise').querySelector('p')!.textContent =
      (waiting ? `${plural(waiting, 'position')} from your own games, ready to try again.` : 'All done for today. Solved positions come back later.') + (known ? ` ${known} learned.` : '')
    el('practise').querySelector('button')!.hidden = !waiting
  }
  function practise(list: Puzzle[]) {
    if (!list.length) return
    for (const board of boards) board.destroy()
    boards = []
    closePractice = mountPractice(root, list, () => {
      closePractice?.()
      left = true
      inner = mountImprove(root, themed, planner)
    })
  }
  el('practise').querySelector('button')!.addEventListener('click', () => practise(ready()))
  el('report').addEventListener('click', (event) => {
    const { theme, puzzles: other, step, habit } = (event.target as HTMLElement).dataset
    if (step && plan) planner.open(plan, step as Step)
    if (other) themed(other)
    if (theme) practise(ready(theme as Theme))
    if (habit) practise([listed[Number(habit)]])
  })
  let inner: (() => void) | undefined
  el('check').addEventListener('click', () => loaded && void start(todo()))
  el('halt').addEventListener('click', () => job?.abort())
  redraw()
  reload().catch((error) => say(`Could not read your games: ${error instanceof Error ? error.message : error}`))
  return () => {
    if (inner) return inner()
    closePractice?.()
    for (const board of boards) board.destroy()
    left = true
    if (!job) status = ''
  }
}
