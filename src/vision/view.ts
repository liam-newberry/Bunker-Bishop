// The Board vision screen: three drills against the clock.
import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import '../game/game.css'
import { jsonFile } from '../jsonFile'
import '../practice/practice.css'
import { getPref, setPref } from '../prefs'
import '../puzzles/puzzles.css'
import { clockText } from '../puzzles/rush'
import { allPuzzles } from '../puzzles/store'
import '../review/review.css'
import { playMove, playSound } from '../sound'
import { trained } from '../today/store'
import { DRILLS, isJump, jumps, nextLoose, nextSquare, nextTarget, PENALTY, SECONDS, type Drill } from './vision'
import './vision.css'

type Best = Partial<Record<Drill, number>>
const file = jsonFile<Best>('vision.json', 'board vision', (saved) =>
  saved && typeof saved === 'object' && !Array.isArray(saved) && Object.values(saved).every(Number.isInteger))

const KINDS = Object.keys(DRILLS) as Drill[]
const EMPTY = '8/8/8/8/8/8/8/8'
const chips = (name: string, label: string, all: readonly (readonly [string, string])[]) =>
  `<fieldset class="chips seg lengths" data-id="${name}" aria-label="${label}">${all.map(([value, text]) => `<label><input type="radio" name="${name}" value="${value}" /><span>${text}</span></label>`).join('')}</fieldset>`

/** Call the returned function before removing it. */
export function mountVision(root: HTMLElement) {
  // Our own words only, so safe as HTML.
  root.innerHTML = `
    <div class="review practice puzzles vision">
      <div class="column"><div class="board"></div></div>
      <div class="panel report">
        ${chips('vision', 'Drill', KINDS.map((d) => [d, DRILLS[d].name] as const))}
        ${chips('visionside', 'Side of the board', [['white', 'As White'], ['black', 'As Black']])}
        <div class="race" data-id="race" hidden><b data-id="clock" role="timer"></b><span data-id="cost"></span></div>
        <div class="elo"><small>Score</small><b data-id="number">0</b><small data-id="record"></small></div>
        <h3 data-id="ask"></h3>
        <p data-id="about"></p>
        <p class="verdict" data-id="verdict" role="status"></p>
        <button class="primary" data-id="next">Start</button>
      </div>
    </div>`
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`[data-id="${id}"]`)!
  const start = el<HTMLButtonElement>('next')
  const board = root.querySelector<HTMLElement>('.board')!
  const ground = Chessground(board, { viewOnly: true, coordinates: false, fen: EMPTY, animation: { duration: 120 } })
  let drill = KINDS.find((d) => d === getPref('vision')) ?? 'squares'
  let best: Best = {}
  let fens: string[] = []
  let closed = false
  let running = false
  let score = 0
  let before = 0 // your best as the run began
  let ends = 0
  let warned = false
  let ticker: ReturnType<typeof setInterval> | undefined
  let pause: ReturnType<typeof setTimeout> | undefined
  // What is asked now
  let goals: string[] = [] // still to be found
  let found: string[] = []
  let knight = 'd4'

  const mark = (wrong?: string) =>
    ground.set({
      highlight: {
        custom: new Map<Key, string>([
          ...found.map((s) => [s as Key, 'found'] as const),
          ...(drill === 'knight' && running ? goals.map((s) => [s as Key, 'goal'] as const) : []),
          ...(wrong ? [[wrong as Key, 'wrong'] as const] : []),
        ]),
      },
    })

  function paint() {
    el('number').textContent = String(score)
    el('record').textContent = best[drill] ? `Best: ${best[drill]}` : 'No best yet'
  }

  /** The screen before a run. */
  function show() {
    stop()
    score = 0
    goals = found = []
    ground.set({ fen: drill === 'knight' ? place(knight) : EMPTY, orientation: getPref('visionside') === 'black' ? 'black' : 'white' })
    mark()
    el('ask').textContent = DRILLS[drill].ask
    el('about').textContent = `${DRILLS[drill].about} You have ${SECONDS} seconds. A wrong tap costs ${PENALTY}.`
    el('verdict').textContent = ''
    el('race').hidden = true
    start.textContent = 'Start'
    paint()
  }

  function ask() {
    found = []
    el('cost').textContent = ''
    if (drill === 'squares') {
      goals = [nextSquare(last)]
      el('ask').textContent = goals[0]
    } else if (drill === 'knight') {
      goals = [nextTarget(knight)]
      hint()
    } else {
      const next = nextLoose(fens)
      if (!next) return finish('There are no positions to show.')
      goals = next.answers
      ground.set({ fen: next.fen, animation: { enabled: false } })
      ground.set({ animation: { enabled: true } })
      hint()
    }
    mark()
  }
  let last: string | undefined
  function hint() {
    const n = drill === 'knight' ? jumps(knight, goals[0]) : goals.length
    el('ask').textContent = drill === 'knight' ? `Shortest way: ${n} ${n === 1 ? 'jump' : 'jumps'} to go` : `${n} loose ${n === 1 ? 'piece' : 'pieces'} to find`
  }

  function tap(square: string) {
    if (!running || !goals.length || found.includes(square)) return
    if (drill === 'knight') {
      if (square === knight) return
      if (!isJump(knight, square) || jumps(square, goals[0]) >= jumps(knight, goals[0])) return miss(square)
      knight = square
      ground.set({ fen: place(knight) })
      playMove('N')
      if (square !== goals[0]) return hint()
    } else if (!goals.includes(square)) return miss(square)
    last = square
    found = [...found, square]
    goals = goals.filter((g) => g !== square)
    mark()
    if (goals.length) return hint()
    score++
    // Kept at once, so leaving mid-run can't lose it.
    if (score > (best[drill] ?? 0)) {
      best = { ...best, [drill]: score }
      file.write(best).catch((error) => closed || (el('about').textContent = `Could not save: ${error}`))
    }
    paint()
    if (drill === 'squares') void playMove('e4')
    clearTimeout(pause)
    pause = setTimeout(ask, drill === 'loose' ? 350 : 150)
  }

  function miss(square: string) {
    ends -= PENALTY * 1000
    mark(square)
    el('cost').textContent = `−${PENALTY} s`
    clearTimeout(pause)
    pause = setTimeout(() => {
      mark()
      el('cost').textContent = ''
    }, 400)
    tick()
  }

  function tick() {
    const left = ends - Date.now()
    el('clock').textContent = clockText(left)
    el('race').classList.toggle('low', left < 10_000)
    if (left < 10_000 && !warned) {
      warned = true
      void playSound('low')
    }
    if (left <= 0) finish('Time is up.')
  }

  function stop() {
    running = false
    clearInterval(ticker)
    clearTimeout(pause)
  }

  function finish(why: string) {
    stop()
    if (score) void trained().catch(() => {})
    // What was left to find, for a look afterwards.
    found = [...found, ...goals]
    mark()
    el('cost').textContent = ''
    el('ask').textContent = `${why} You scored ${score}.`
    el('about').textContent = goals.length ? `The last ${goals.length === 1 ? 'one was' : 'ones were'} ${goals.join(', ')}.` : ''
    el('verdict').textContent = score > before ? 'A new best!' : ''
    el('verdict').dataset.tone = 'good'
    goals = []
    choices(true)
    start.hidden = false
    start.textContent = 'Play again'
    start.focus()
  }

  function choices(shown: boolean) {
    el('vision').hidden = el('visionside').hidden = !shown
  }

  start.addEventListener('click', () => {
    show()
    before = best[drill] ?? 0
    running = true
    warned = false
    ends = Date.now() + SECONDS * 1000
    choices(false)
    start.hidden = true
    el('race').hidden = false
    el('about').textContent = ''
    ask()
    if (!running) return
    tick()
    ticker = setInterval(tick, 100)
  })
  board.addEventListener('pointerdown', (event) => {
    const square = event.isPrimary && event.button === 0 && ground.getKeyAtDomPos([event.clientX, event.clientY])
    if (square) tap(square)
  })
  for (const box of root.querySelectorAll<HTMLInputElement>('[name=vision], [name=visionside]')) {
    box.checked = box.value === (box.name === 'vision' ? drill : getPref('visionside') ?? 'white')
    box.addEventListener('change', () => {
      setPref(box.name, box.value)
      if (box.name === 'vision') drill = box.value as Drill
      show()
    })
  }

  show()
  start.disabled = true
  Promise.all([file.read(), allPuzzles()]).then(
    ([saved, puzzles]) => {
      if (closed) return
      best = saved ?? {}
      fens = puzzles.map((p) => p.fen)
      start.disabled = false
      paint()
    },
    (error) => closed || (el('about').textContent = `Could not open this: ${error instanceof Error ? error.message : error}`),
  )
  return () => {
    closed = true
    stop()
    ground.destroy()
  }
}

/** A board with only a white knight here. */
function place(square: string) {
  const file = square.charCodeAt(0) - 97
  return EMPTY.split('/').map((row, i) => (8 - i === Number(square[1]) ? `${file || ''}N${7 - file || ''}` : row)).join('/')
}
