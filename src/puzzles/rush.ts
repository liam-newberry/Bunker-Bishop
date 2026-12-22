// Puzzle Rush: as many as you can, harder and harder, until time or three misses.
import { playSound } from '../sound'
import { choose, type Puzzle } from './puzzles'
import type { createSolver } from './solver'

/** Seconds; 0 has no clock. */
export const LENGTHS: Record<string, number> = { '3 min': 180, '5 min': 300, Survival: 0 }
export const LIVES = 3

/** How hard the next one is, after this many. */
export const difficulty = (tried: number) => Math.min(2800, 450 + 45 * tried)

/** For example "2:05", or "0:09.4" near the end. */
export function clockText(ms: number) {
  if (ms < 10_000) return `0:0${(Math.floor(Math.max(0, ms) / 100) / 10).toFixed(1)}`
  const s = Math.ceil(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

interface Deps {
  all: () => Puzzle[]
  best: () => Record<string, number>
  keep: (best: Record<string, number>) => void
}

export function createRush(el: (id: string) => HTMLElement, solver: Pick<ReturnType<typeof createSolver>, 'load' | 'stop'>, { all, best, keep }: Deps) {
  let running = false
  let length = '3 min'
  let results: { puzzle: Puzzle; solved: boolean }[] = []
  let ends = 0
  let before = 0 // your best as the run began
  let warned = false
  let ticker: ReturnType<typeof setInterval> | undefined
  let pause: ReturnType<typeof setTimeout> | undefined
  const solved = () => results.filter((r) => r.solved).length
  const misses = () => results.length - solved()

  function paint() {
    el('label').textContent = 'Solved'
    el('number').textContent = String(solved())
    const top = best()[length]
    el('record').textContent = top ? `Best for ${length}: ${top}` : `No best for ${length} yet`
    el('lives').textContent = '✕'.repeat(misses()) + '○'.repeat(LIVES - misses())
    el('lives').setAttribute('aria-label', `${misses()} of ${LIVES} misses`)
  }

  function tick() {
    const left = ends - Date.now()
    el('clock').textContent = LENGTHS[length] ? clockText(left) : 'No clock'
    el('race').classList.toggle('low', !!LENGTHS[length] && left < 10_000)
    if (!LENGTHS[length]) return
    if (left < 10_000 && !warned) {
      warned = true
      void playSound('low')
    }
    if (left <= 0) finish('Time is up.')
  }

  function next() {
    const puzzle = choose(all(), difficulty(results.length), new Set(results.map((r) => r.puzzle.id)))
    el('verdict').textContent = ''
    if (puzzle) solver.load(puzzle, 250)
    else finish('You have done every puzzle.')
  }

  function stop() {
    running = false
    clearInterval(ticker)
    clearTimeout(pause)
    solver.stop()
  }

  function finish(why: string) {
    stop()
    const score = solved()
    el('ask').textContent = `${why} You solved ${score}.`
    el('about').textContent = misses() ? 'Click a miss to try it again.' : ''
    el('verdict').textContent = score > before ? 'A new best!' : ''
    el('verdict').dataset.tone = 'good'
    el('results').replaceChildren(
      ...results.map(({ puzzle, solved }) => {
        const button = document.createElement('button')
        button.textContent = solved ? '✓' : '✕'
        button.dataset.solved = String(solved)
        button.title = `Rated ${puzzle.rating}`
        button.setAttribute('aria-label', `${solved ? 'Solved' : 'Missed'}, rated ${puzzle.rating}. Try it again`)
        button.addEventListener('click', () => {
          el('verdict').textContent = ''
          el('about').textContent = 'Try it again. No clock this time.'
          el('tools').hidden = false
          solver.load(puzzle)
        })
        return button
      }),
    )
    el('lengths').hidden = false
    el('next').textContent = 'Play again'
    el('next').hidden = false
  }

  return {
    get running() {
      return running
    },
    stop,
    /** The screen before a run. */
    show() {
      length = Object.keys(LENGTHS).find((l) => document.querySelector<HTMLInputElement>(`[name=length][value="${l}"]`)?.checked) ?? length
      results = []
      paint()
      el('ask').textContent = 'Solve as many as you can'
      el('about').textContent = `They get harder as you go. The run ends at ${LIVES} misses${LENGTHS[length] ? ` or after ${length}` : ''}. No hints.`
      el('next').hidden = false
    },
    start() {
      stop()
      results = []
      before = best()[length] ?? 0
      warned = false
      running = true
      ends = Date.now() + LENGTHS[length] * 1000
      for (const id of ['next', 'tools', 'lengths']) el(id).hidden = true
      el('results').replaceChildren()
      el('verdict').textContent = el('about').textContent = ''
      el('race').hidden = false
      paint()
      tick()
      ticker = setInterval(tick, 100)
      next()
    },
    scored(puzzle: Puzzle, right: boolean) {
      results.push({ puzzle, solved: right })
      // Kept at once, so leaving mid-run can't lose it.
      if (right && solved() > (best()[length] ?? 0)) keep({ ...best(), [length]: solved() })
      el('verdict').textContent = right ? 'Right!' : 'Missed.'
      el('verdict').dataset.tone = right ? 'good' : 'bad'
      paint()
      const over = misses() >= LIVES
      pause = setTimeout(() => (over ? finish('Three misses.') : next()), right ? 300 : 600)
    },
  }
}
