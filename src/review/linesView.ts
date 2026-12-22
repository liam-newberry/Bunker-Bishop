// The panel that shows Stockfish's best lines beside the board.
import { Chess } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { getPref, setPref } from '../prefs'
import { stockfishTransport } from './engine'
import { lineSan } from './explain'
import { createLines, scoreText, type Line } from './lines'
import './lines.css'

const LENGTH = 8 // moves shown per line

/** `play` gets the position and the moves up to the one that was clicked. */
export function mountLines(root: HTMLElement, play: (fen: string, moves: string[]) => void) {
  root.className = 'lines'
  root.innerHTML = `
    <label class="check"><input type="checkbox" /> Engine lines <small></small></label>
    <ol></ol>`
  const box = root.querySelector('input')!
  const list = root.querySelector('ol')!
  const depth = root.querySelector('small')!
  box.checked = getPref('lines') !== 'off'
  let fen: string | undefined
  let engine: ReturnType<typeof createLines> | undefined

  function draw(at: string, lines: Line[]) {
    if (at !== fen) return
    const black = at.split(' ')[1] === 'b'
    const first = Number(at.split(' ')[5]) || 1
    depth.textContent = `depth ${lines[0].depth}`
    // Built as nodes: nothing here is read as HTML.
    list.replaceChildren(
      ...lines.map((line) => {
        const item = document.createElement('li')
        const score = document.createElement('b')
        score.textContent = scoreText(line, black)
        score.className = score.textContent.startsWith('-') ? 'black' : 'white'
        item.append(score)
        lineSan(at, line.pv, LENGTH).forEach((san, i) => {
          const ply = i + (black ? 1 : 0)
          const number = ply % 2 === 0 ? `${first + ply / 2}. ` : i === 0 ? `${first}… ` : ''
          const move = document.createElement('button')
          move.textContent = number + san
          move.addEventListener('click', () => play(at, line.pv.slice(0, i + 1)))
          item.append(move)
        })
        return item
      }),
    )
  }

  function look() {
    const on = box.checked && !!fen
    list.hidden = !on
    if (!on) depth.textContent = ''
    if (!on) return engine?.show()
    // A finished game has no lines.
    if (Chess.fromSetup(parseFen(fen!).unwrap()).unwrap().isEnd()) {
      list.replaceChildren()
      depth.textContent = ''
      return engine?.show()
    }
    engine ??= createLines(stockfishTransport((error) => (depth.textContent = error.message)), draw)
    engine.show(fen)
  }
  box.addEventListener('change', () => {
    setPref('lines', box.checked ? 'on' : 'off')
    look()
  })

  return {
    /** The position on the board, or nothing to hide the lines (they would give an answer away). */
    show(next?: string) {
      root.hidden = !next
      if (next !== fen) list.replaceChildren()
      fen = next
      look()
    },
    get on() {
      return box.checked
    },
    close: () => engine?.close(),
  }
}
