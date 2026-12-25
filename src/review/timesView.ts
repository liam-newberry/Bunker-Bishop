// The small time chart under the score graph: White's bars go up, Black's go down.
import type { GameRecord } from '../types'
import { moveTimes, spoken, typical } from './times'
import './times.css'

/** Goes right after `graph` and shares its width. Without times nothing is shown. */
export function mountTimes(graph: Element, game: GameRecord, pick: (index: number) => void) {
  const times = moveTimes(game)
  if (!times) return { show() {} }
  const box = document.createElement('div')
  box.className = 'times'
  graph.after(box)

  const blackFirst = game.moves[0].fenBefore.split(' ')[1] === 'b' ? 1 : 0
  const steps = Math.max(1, times.length - 1)
  const longest = Math.max(1, ...times.map((t) => t ?? 0))
  const width = Math.min(4, 70 / times.length)
  // A square root keeps quick moves visible beside a long think. Numbers only, so safe as HTML.
  const bars = times.map((ms, i) => {
    const tall = ms === undefined ? 0 : Math.max(2, 48 * Math.sqrt(ms / longest))
    const white = i % 2 === blackFirst
    return `<rect class="${white ? 'w' : 'b'}" x="${(i / steps) * 100 - width / 2}" y="${white ? 50 - tall : 50}" width="${width}" height="${tall}"/>`
  })
  box.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Time spent on each move">${bars.join('')}</svg><p></p>`
  const chart = box.querySelector('svg')!
  const rects = chart.querySelectorAll('rect')
  const usual = [blackFirst, 1 - blackFirst].map((parity) => typical(times, parity))

  chart.addEventListener('click', (event) => {
    const { left, width } = chart.getBoundingClientRect()
    pick(Math.min(times.length - 1, Math.max(0, Math.round(((event.clientX - left) / width) * steps))))
  })

  return {
    /** Marks the move on the board; -1 is the start. */
    show(index: number) {
      rects.forEach((r, i) => r.classList.toggle('now', i === index))
      box.querySelector('p')!.textContent =
        index < 0
          ? `Usual time per move: ${['White', 'Black'].flatMap((name, i) => (usual[i] === undefined ? [] : [`${name} ${spoken(usual[i])}`])).join(', ')}`
          : times[index] === undefined ? 'No time was kept for this move' : `This move took ${spoken(times[index]!)}`
    },
  }
}
