// Builds public/puzzles.csv from the Lichess puzzles (database.lichess.org, CC0).
// curl -s https://database.lichess.org/lichess_db_puzzle.csv.zst | zstd -dc | node scripts/build-puzzles.mjs
import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { Chess } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'

const PER_BAND = 2000 // puzzles for each 100 rating points
const PER_THEME = 40 // of which at least this many of each theme, where there are that many
const [LOWEST, HIGHEST] = [400, 2900]
// How long or decisive a puzzle is, or who played: nothing to practice.
const SKIP = new Set(['advantage', 'crushing', 'equality', 'mate', 'oneMove', 'short', 'long', 'veryLong', 'master', 'masterVsMaster', 'superGM'])

/** A fixed shuffle, so the same file always gives the same puzzles. */
const order = (id) => [...id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)

const bands = new Map()
let columns
for await (const text of createInterface({ input: process.stdin })) {
  const cells = text.split(',')
  if (!columns) {
    columns = Object.fromEntries(cells.map((name, i) => [name, i]))
    continue
  }
  const cell = (name) => cells[columns[name]]
  const rating = Number(cell('Rating'))
  if (rating < LOWEST || rating >= HIGHEST) continue
  const [liked, plays, spread] = [Number(cell('Popularity')), Number(cell('NbPlays')), Number(cell('RatingDeviation'))]
  if (liked < 80 || plays < 100 || spread > 110) continue
  const good = liked >= 90 && plays >= 500 && spread <= 90 // the rest only fill thin bands
  const band = Math.floor(rating / 100)
  if (!bands.has(band)) bands.set(band, [])
  const id = cell('PuzzleId')
  bands.get(band).push({
    id, rating, good, at: order(id),
    fen: cell('FEN'), moves: cell('Moves'),
    themes: cell('Themes').split(' ').filter((t) => t && !SKIP.has(t)),
    game: /lichess\.org\/(?:game\/)?(\w{8})/.exec(cell('GameUrl'))[1],
  })
}

const games = new Set()
const chosen = []
for (const [, all] of [...bands].sort((a, b) => a[0] - b[0])) {
  all.sort((a, b) => Number(b.good) - Number(a.good) || a.at - b.at)
  const picked = new Set()
  const take = (p) => {
    if (picked.has(p) || games.has(p.game)) return
    games.add(p.game)
    picked.add(p)
  }
  const count = new Map()
  for (const p of all) {
    if (!p.good || !p.themes.some((t) => (count.get(t) ?? 0) < PER_THEME)) continue
    const before = picked.size
    take(p)
    if (picked.size > before) for (const t of p.themes) count.set(t, (count.get(t) ?? 0) + 1)
  }
  for (const p of all) if (picked.size < PER_BAND) take(p)
  chosen.push(...picked)
}

for (const p of chosen) {
  const pos = Chess.fromSetup(parseFen(p.fen).unwrap()).unwrap()
  const moves = p.moves.split(' ')
  if (moves.length % 2) throw new Error(`${p.id} does not end on the solver's move`)
  for (const uci of moves) {
    const move = parseUci(uci)
    if (!pos.isLegal(move)) throw new Error(`${p.id} has an illegal move: ${uci}`)
    pos.play(move)
  }
}

// The first line names the themes; each puzzle lists them as letters, and leaves the move counters out.
const themes = [...new Set(chosen.flatMap((p) => p.themes))].sort()
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&*+-./:;<=>?@^_~'
if (themes.length > LETTERS.length) throw new Error(`${themes.length} themes are too many`)
const rows = chosen
  .sort((a, b) => a.rating - b.rating || (a.id < b.id ? -1 : 1))
  .map((p) => [p.id, p.fen.split(' ').slice(0, 4).join(' '), p.moves, p.rating, p.themes.map((t) => LETTERS[themes.indexOf(t)]).join('')].join(','))
const out = [themes.join(','), ...rows].join('\n') + '\n'
writeFileSync(new URL('../public/puzzles.csv', import.meta.url), out)
console.log(rows.length, 'puzzles,', themes.length, 'themes,', (out.length / 1e6).toFixed(1), 'MB')
for (const [band] of [...bands].sort((a, b) => a[0] - b[0])) console.log(band * 100, chosen.filter((p) => Math.floor(p.rating / 100) === band).length)
console.log(themes.map((t) => `${t} ${chosen.filter((p) => p.themes.includes(t)).length}`).join(', '))
