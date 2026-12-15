// Looks chosen in Settings, as CSS rules keyed on attributes of <body>.
// Art and colors in this folder were made for this project (drawn with Codex).
import data from './themes.json'
import wood from './wood.svg?raw'
import marble from './marble.svg?raw'

const art = import.meta.glob('./{rounded,sharp}/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const url = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`

export const PIECE_SETS = ['Classic', 'Rounded', 'Sharp']
/** The first is the look the app started with. */
export const ACCENTS = [
  { name: 'Gold', color: '#fdbf2d', shade: '#b78512', text: '#1a1403' },
  ...data.accents.filter((a) => a.name !== 'Sunflower'),
]
const TEXTURES = [
  { name: 'Wood', light: '#e5c79c', dark: '#a3704a', svg: wood },
  { name: 'Marble', light: '#e4e5df', dark: '#748a8c', svg: marble },
]
export const BOARDS = [
  { name: 'Brown', light: '#f0d9b5', dark: '#b58863' },
  { name: 'Blue', light: '#e8ebef', dark: '#5b7ea8' },
  { name: 'Green', light: '#ebecd0', dark: '#6f9254' },
  { name: 'Grey', light: '#dcdcdc', dark: '#86888a' },
  ...data.boards,
  ...TEXTURES,
]

/** One piece drawn in its colors. */
export function pieceSvg(set: string, role: string, color: 'white' | 'black') {
  const [fill, line, detail] = color === 'white' ? ['#fff', '#222', '#222'] : ['#333', '#111', '#ddd']
  return art[`./${set.toLowerCase()}/${role}.svg`].replaceAll('FILL', fill).replaceAll('LINE', line).replaceAll('DETAIL', detail)
}

export function themeCss() {
  const rules = ACCENTS.map(
    (a) => `body[data-accent='${a.name}'] { --gold: ${a.color}; --gold-dark: ${a.shade}; --on-gold: ${a.text}; }`,
  )
  const l = data.light
  rules.push(
    `body[data-mode='Light'] { --bg: ${l.bg}; --card: ${l.card}; --raised: ${l.raised}; --line: ${l.line}; --muted: ${l.muted}; --text: ${l.text}; --inset: ${l.inset}; }`,
  )
  for (const b of BOARDS) rules.push(`body[data-board='${b.name}'] { --light-square: ${b.light}; --dark-square: ${b.dark}; }`)
  for (const t of TEXTURES)
    rules.push(
      `body[data-board='${t.name}'] .cg-wrap cg-board { background-image: ${url(t.svg)}; }`,
      // The preview in Settings: each square shows its half of the two-by-two tile.
      `body[data-board='${t.name}'] .sample span { background-image: ${url(t.svg)}; background-size: 200% 200%; }`,
      `body[data-board='${t.name}'] .sample span:nth-child(even) { background-position: 100% 0; }`,
    )
  for (const set of PIECE_SETS.slice(1))
    for (const role of ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'])
      for (const color of ['white', 'black'] as const)
        rules.push(`body[data-pieces='${set}'] .cg-wrap piece.${role}.${color} { background-image: ${url(pieceSvg(set, role, color))}; }`)
  return rules.join('\n')
}
