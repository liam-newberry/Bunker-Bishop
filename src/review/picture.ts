// Draws the picture of a finished review, on this device. Nothing is sent anywhere.
import { parseSquare } from 'chessops/util'
import type { Label } from './classify'
import { placed, spot, type Card } from './card'
import { iconShapes } from './icons'

const [WIDTH, HEIGHT, EDGE] = [1080, 1350, 60]
const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'

async function load(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}
const svg = (box: string, inside: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="${box}">${inside}</svg>`)}`

/** The board and pieces chosen in Settings: whatever picture the style sheet gives them. */
function looks() {
  const wrap = document.createElement('div')
  wrap.className = 'cg-wrap'
  wrap.style.cssText = 'position:fixed;visibility:hidden;width:80px;height:80px'
  const board = document.createElement('cg-board')
  wrap.append(board)
  document.body.append(wrap)
  const picture = (node: Element) => /^url\("(.*)"\)$/s.exec(getComputedStyle(node).backgroundImage)?.[1].replaceAll('\\"', '"')
  const pieces = new Map<string, string>()
  for (const color of ['white', 'black'])
    for (const role of ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']) {
      const piece = document.createElement('piece')
      piece.className = `${color} ${role}`
      board.append(piece)
      pieces.set(`${color} ${role}`, picture(piece)!)
    }
  const texture = picture(board)
  wrap.remove()
  return { pieces, texture }
}

/** `last` is the last move, as in e2e4. */
export async function drawPicture(card: Card, fen: string, last: string | undefined, turned: boolean): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [WIDTH, HEIGHT]
  const pen = canvas.getContext('2d')!
  const style = getComputedStyle(document.body)
  const color = (name: string) => style.getPropertyValue(`--${name}`).trim()
  const box = (x: number, y: number, w: number, h: number, fill: string, round = 22) => {
    pen.fillStyle = fill
    pen.beginPath()
    pen.roundRect(x, y, w, h, round)
    pen.fill()
  }
  /** Words cut to fit `most`. */
  const write = (text: string, x: number, y: number, size: number, { weight = 500, fill = color('text'), align = 'left' as CanvasTextAlign, most = WIDTH } = {}) => {
    pen.font = `${weight} ${size}px ${FONT}`
    pen.fillStyle = fill
    pen.textAlign = align
    let shown = text
    while (shown && pen.measureText(shown).width > most) shown = `${[...shown.replace(/…$/, '')].slice(0, -1).join('')}…`
    pen.fillText(shown, x, y)
    return pen.measureText(shown).width
  }
  const inner = WIDTH - 2 * EDGE

  pen.fillStyle = color('bg')
  pen.fillRect(0, 0, WIDTH, HEIGHT)
  write(card.headline, WIDTH / 2, 92, 46, { weight: 750, align: 'center', most: inner })
  write(card.opening, WIDTH / 2, 132, 25, { fill: color('muted'), align: 'center', most: inner })

  // One card for each player, the result between them.
  const wide = 400
  for (const [side, x] of [[card.white, EDGE], [card.black, WIDTH - EDGE - wide]] as const) {
    box(x, 162, wide, 168, color('card'))
    const white = side === card.white
    pen.lineWidth = 2
    pen.strokeStyle = color('muted')
    box(x + 26, 187, 24, 24, white ? '#fff' : '#111', 6)
    pen.stroke()
    write(side.name, x + 64, 208, 28, { weight: 650, most: wide - 90 })
    write(side.accuracy, x + 26, 278, 50, { weight: 750 })
    write('Accuracy', x + 26, 310, 21, { fill: color('muted') })
    if (side.rating === undefined) continue
    write(String(side.rating), x + wide - 26, 278, 50, { weight: 750, align: 'right' })
    write('Game rating', x + wide - 26, 310, 21, { fill: color('muted'), align: 'right' })
  }
  write(card.result, WIDTH / 2, 258, 34, { weight: 700, align: 'center' })

  // The final position.
  const [size, left, top] = [640, (WIDTH - 640) / 2, 360]
  const cell = size / 8
  const { pieces, texture } = looks()
  pen.save()
  pen.beginPath()
  pen.roundRect(left, top, size, size, 14)
  pen.clip()
  if (texture) {
    // One tile covers two by two squares.
    const tile = await load(texture)
    for (let i = 0; i < 16; i++) pen.drawImage(tile, left + (i % 4) * cell * 2, top + (i >> 2) * cell * 2, cell * 2, cell * 2)
  } else
    for (let i = 0; i < 64; i++) {
      pen.fillStyle = color(((i & 7) + (i >> 3)) % 2 ? 'dark-square' : 'light-square')
      pen.fillRect(left + (i & 7) * cell, top + (i >> 3) * cell, cell, cell)
    }
  for (const name of last ? [last.slice(0, 2), last.slice(2, 4)] : []) {
    const { x, y } = spot(parseSquare(name)!, turned)
    pen.fillStyle = 'rgba(255, 213, 74, 0.5)'
    pen.fillRect(left + x * cell, top + y * cell, cell, cell)
  }
  const drawn = new Map(await Promise.all([...pieces].map(async ([name, src]) => [name, await load(src)] as const)))
  for (const { role, color: owner, x, y } of placed(fen, turned)) pen.drawImage(drawn.get(`${owner} ${role}`)!, left + x * cell, top + y * cell, cell, cell)
  pen.restore()

  // How many moves of each grade.
  const [table, names] = [1024, 100]
  box(EDGE, table, inner, 214, color('card'))
  if (card.note) write(card.note, WIDTH / 2, table + 117, 28, { fill: color('muted'), align: 'center', most: inner - 52 })
  else {
    const step = (inner - names - 20) / card.grades.length
    const icons = await Promise.all(card.grades.map((grade: Label) => load(svg('0 0 100 100', iconShapes(grade)))))
    write('White', EDGE + 26, table + 128, 22, { fill: color('muted') })
    write('Black', EDGE + 26, table + 182, 22, { fill: color('muted') })
    for (const [i, grade] of card.grades.entries()) {
      const x = EDGE + names + step * (i + 0.5)
      pen.drawImage(icons[i], x - 23, table + 18, 46, 46)
      write(grade[0].toUpperCase() + grade.slice(1), x, table + 86, 16, { fill: color('muted'), align: 'center', most: step - 4 })
      for (const [n, y] of [[card.white.counts[grade], 130], [card.black.counts[grade], 184]])
        write(String(n), x, table + y, 30, { weight: 650, align: 'center', fill: color(n ? 'text' : 'muted') })
    }
  }

  // The bishop from the sidebar.
  const gold = color('gold-ink')
  const logo = await load(svg('0 0 24 24', `<path fill="none" stroke="${gold}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M6 21h12M8 18h8M9 18c-4-4-2-9 3-13 5 4 7 9 3 13M12 5V3M10.5 12.5l3-3"/>`))
  pen.font = `750 30px ${FONT}`
  const name = pen.measureText('Bunker Bishop').width
  const start = (WIDTH - name - 54) / 2
  pen.drawImage(logo, start, 1268, 42, 42)
  write('Bunker Bishop', start + 54, 1300, 30, { weight: 750 })
  return canvas
}
