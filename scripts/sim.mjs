// Plays whole games in the terminal without waiting for anyone to think. The app's own game, bot, clock and review
// code runs on a pretend clock: "the bot thought for 12 seconds" moves it on by 12 seconds, at once. Nothing is saved
// unless you ask, and the app's games are never touched.
//
//   npm run sim -- --games 20 --time 3+0 --you 1500 --bot 1400 --review
//
//   --games 10       how many
//   --time 3+0       minutes + seconds a move, or "none"; several with commas take turns
//   --you 1500       your rating, played by the bot's model too
//   --bot 1500       the bot's rating
//   --who plays      or leaves:6 (walks away after 6 moves) or resigns:16
//   --quick          any legal move after any time, without the bot's model: only for testing clocks, endings and saving
//   --rated          the bot may resign, as in rated games
//   --review         review each game with Stockfish and show the seven grades
//   --show           print every move with the time it took
//   --out games.pgn  keep the games
//   --seed 1         the same number gives the same games
//   --jobs 4         how many to play at once
//   --only 7         play just the 7th of these games again
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createServer } from 'vite'

const text = (value) => ({ type: 'string', default: value })
const { values: ask } = parseArgs({
  options: {
    games: text('10'), time: text('3+0'), you: text('1500'), bot: text('1500'), who: text('plays'), seed: text('1'), jobs: text('4'),
    out: { type: 'string' }, rated: { type: 'boolean' }, quick: { type: 'boolean' }, review: { type: 'boolean' }, show: { type: 'boolean' }, only: { type: 'string' }, part: { type: 'string' },
  },
})
const games = Number(ask.games)
const jobs = ask.only ? 1 : Math.min(Number(ask.jobs), games)
const root = fileURLToPath(new URL('..', import.meta.url))
const real = { now: Date.now, random: Math.random, setTimeout, setInterval, clearTimeout, clearInterval }

if (ask.part === undefined) await share()
else await play(Number(ask.part))

/** Splits the games over several processes and adds up what they found. */
async function share() {
  const started = real.now()
  const found = []
  await Promise.all(Array.from({ length: jobs }, (_, part) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2), '--part', String(part)], { stdio: ['ignore', 'pipe', 'inherit'] })
    createInterface({ input: child.stdout }).on('line', (line) => {
      if (!line.startsWith('{"n":')) return console.log(line)
      const game = JSON.parse(line)
      found.push(game)
      console.log(game.line)
      for (const problem of game.problems) console.log(`   PROBLEM: ${problem}`)
    })
    child.on('close', (code) => (code ? reject(new Error(`part ${part} stopped`)) : resolve()))
  })))
  found.sort((a, b) => a.n - b.n)
  if (ask.out) writeFileSync(ask.out, found.map((g) => g.pgn).join('\n'))
  const count = (list) => Object.entries(Object.groupBy(list, (x) => x)).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => `${k} ${v.length}`).join(', ')
  const spent = (real.now() - started) / 1000
  const played = found.reduce((sum, g) => sum + g.clockMs, 0) / 1000
  const problems = found.flatMap((g) => g.problems)
  console.log(`\n${found.length} games in ${spent.toFixed(0)} s that would have taken ${(played / 60).toFixed(0)} minutes`)
  console.log(`Ended by: ${count(found.map((g) => g.reason))}`)
  if (ask.review) for (const [i, label] of found[0].grades.entries()) console.log(`${label[0].padEnd(11)}${count(found.map((g) => g.grades[i][1] ?? 'none'))}`)
  console.log(problems.length ? `${problems.length} PROBLEMS` : 'No problems found')
  process.exitCode = problems.length || found.length < (ask.only ? 1 : games) ? 1 : 0
}

/** Date.now and the timers, moved on by hand. */
function pretendClock() {
  let [now, last] = [real.now(), 0]
  const timers = new Map()
  const add = (run, ms = 0, every) => (timers.set(++last, { at: now + Math.max(0, ms), run, every }), last)
  Date.now = () => now
  globalThis.setTimeout = (run, ms) => add(run, ms)
  globalThis.setInterval = (run, ms) => add(run, ms, ms)
  globalThis.clearTimeout = globalThis.clearInterval = (id) => void timers.delete(id)
  return {
    /** Jumps to the next timer and runs it. */
    next() {
      const [id, timer] = [...timers].reduce((a, b) => (b[1].at < a[1].at ? b : a), [0, { at: Infinity }])
      if (!id) throw new Error('nothing left to wait for')
      now = Math.max(now, timer.at)
      if (timer.every) timer.at += timer.every
      else timers.delete(id)
      timer.run()
    },
    stop() {
      Date.now = real.now
      const { setTimeout, setInterval, clearTimeout, clearInterval } = real
      Object.assign(globalThis, { setTimeout, setInterval, clearTimeout, clearInterval })
    },
  }
}

/** The same numbers every time, so a game with a problem can be played again. */
function seeded(seed) {
  let a = seed * 2654435761
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

async function play(part) {
  const vite = await createServer({ root, configFile: false, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null, ws: false } })
  const load = (path) => vite.ssrLoadModule(`/src/${path}.ts`)
  const app = Object.assign({}, ...(await Promise.all(['game/game', 'game/human', 'bot/encode', 'bot/model', 'pgn/pgn', 'pgn/ending', 'review/analyse', 'review/engine', 'review/phases', 'review/store'].map(load))))
  app.makeFen = (await vite.ssrLoadModule('chessops/fen')).makeFen
  const run = !ask.quick && await app.loadModel(readFileSync(`${root}public/maia3/maia3.onnx`))
  let thinking = 0 // answers the model still owes
  /** The app's bot, without the worker around it (src/bot/bot.ts). */
  const bot = {
    load: async () => {},
    async move(fen, elo, otherElo, before, clock) {
      thinking++
      try {
        const { tokens, moves } = app.encode(fen, before, clock)
        if (!run) {
          const uci = moves[Math.floor(Math.random() * moves.length)].uci
          return { uci, probabilities: Object.fromEntries(moves.map((m) => [m.uci, 1 / moves.length])), thinkMs: -4000 * Math.log(1 - Math.random()), losing: 0 }
        }
        const answer = await run(tokens, elo, otherElo)
        const probabilities = app.decode(answer.moves, moves)
        return { uci: app.sample(probabilities), probabilities, thinkMs: app.thinkMs(answer.time), losing: app.losing(answer.result) }
      } finally {
        thinking--
      }
    },
  }
  const stockfish = ask.review && startStockfish(app)
  for (const n of ask.only ? [Number(ask.only) - 1] : Array.from({ length: games }, (_, n) => n).filter((n) => n % jobs === part)) {
    Math.random = seeded(Number(ask.seed) + n)
    const game = await one(n, app, bot, () => thinking)
    Math.random = real.random
    const { record } = game
    const problems = [...game.problems, ...check(record, game, app)]
    let grades
    if (stockfish) {
      const reviewed = await app.analyse(record, stockfish, () => {})
      grades = ['white', 'black'].flatMap((side, i) => {
        const list = app.phaseGrades(reviewed, record, side, i)
        const lost = record.result === (i ? '1-0' : '0-1')
        if (game.reason === 'time' && lost && list.at(-1).cls !== 'blunder') problems.push(`${side} lost on time, but Clock says ${list.at(-1).cls}`)
        return side === game.you ? list : []
      })
    }
    const about = `${String(n + 1).padStart(4)}  ${game.time.padEnd(6)} ${record.white} v ${record.black}  ${record.result} by ${game.reason}, ${Math.ceil(record.moves.length / 2)} moves`
    const average = (odd) => record.moves.filter((_, i) => i % 2 === odd).reduce((sum, m, _, all) => sum + m.elapsedMs / all.length / 1000, 0).toFixed(1)
    const lines = [`${about}, ${average(0)} s and ${average(1)} s a move`]
    if (ask.show) lines.push('   ' + record.moves.map((m, i) => `${i % 2 ? '' : `${i / 2 + 1}. `}${m.san} (${(m.elapsedMs / 1000).toFixed(1)} s)`).join(' '))
    if (grades) lines.push(...grades.map((g) => `      ${g.label.padEnd(11)}${(g.cls ?? '–').padEnd(11)}${g.note}`))
    console.log(JSON.stringify({ n, line: lines.join('\n'), problems, reason: game.reason, clockMs: game.clockMs, pgn: app.toPgn(record), grades: grades?.map((g) => [g.label, g.cls]) }))
  }
  await vite.close()
  process.exit() // Stockfish goes with it
}

/** One game, from the first move to the last. */
async function one(n, app, bot, thinking) {
  const times = ask.time.split(',')
  const time = times[n % times.length]
  const [minutes, increment = 0] = time === 'none' ? [0] : time.split('+').map(Number)
  const [you, botElo] = [Number(ask.you), Number(ask.bot)]
  const playerColor = n % 2 ? 'black' : 'white'
  const [who, after] = ask.who.split(':')
  const problems = []
  const clock = pretendClock()
  const timeControl = { baseMs: minutes * 60_000, incrementMs: increment * 1000 }
  const game = new app.Game({ playerColor, playerElo: you, botElo, timeControl, ...(ask.rated && { rated: { name: 'Bot', rating: you } }) }, bot, () => {}, (error) => problems.push(String(error)))
  let planned = -1 // the move you are already thinking about
  try {
    while (!game.over && !problems.length) {
      const { moves } = game.record
      if (game.playersTurn && planned !== moves.length) {
        planned = moves.length
        const mine = Math.floor(planned / 2)
        if (who === 'resigns' && mine >= Number(after)) { game.resign(); continue }
        if (who !== 'leaves' || mine < Number(after)) void decide(planned)
        else if (!timeControl.baseMs) throw new Error('without a clock, a game you walk away from never ends')
      }
      // The model takes real time, which must not count.
      do await new Promise(setImmediate)
      while (thinking())
      if (!game.over && !problems.length) clock.next()
    }
  } finally {
    game.close()
    clock.stop()
  }
  return { record: game.record, reason: game.reason, you: playerColor, time, clockMs: game.record.moves.reduce((sum, m) => sum + m.elapsedMs, 0), problems }

  /** You: a person of your rating, who may think for too long. */
  async function decide(ply) {
    try {
      const { moves } = game.record
      const left = timeControl.baseMs ? { ...timeControl, leftMs: game.timeLeft(playerColor) } : app.NO_CLOCK
      const { uci, thinkMs } = await bot.move(app.makeFen(game.pos.toSetup()), app.modelElo(you), botElo, moves.slice(-7).map((m) => m.fenBefore), left)
      globalThis.setTimeout(() => {
        if (!game.over && !game.playerMove(uci) && !game.over) problems.push(`your move ${uci} was refused at ply ${ply}`)
      }, Math.max(app.handSpeed(left.leftMs), thinkMs))
    } catch (error) {
      problems.push(String(error))
    }
  }
}

/** What must be true of every finished game. */
function check(record, { reason, time }, app) {
  const wrong = []
  const { baseMs, incrementMs } = record.timeControl
  if (baseMs) record.moves.forEach((m, i) => {
    const before = i < 2 ? baseMs : record.moves[i - 2].clockMs
    if (Math.abs(before - m.elapsedMs + incrementMs - m.clockMs) > 1) wrong.push(`the clock is off at ply ${i}: ${before} - ${m.elapsedMs} + ${incrementMs} is not ${m.clockMs}`)
  })
  if (!baseMs && reason === 'time') wrong.push('lost on time without a clock')
  if (reason === 'checkmate' !== !!record.moves.at(-1)?.san.endsWith('#')) wrong.push(`ended by ${reason} after ${record.moves.at(-1)?.san}`)
  if (record.result === '*') wrong.push(`no result (${time})`)
  const again = app.fromPgn(app.toPgn(record))
  if (app.lostOnTime(again) !== (reason === 'time')) wrong.push('the saved game is wrong about the loss on time')
  for (const key of ['white', 'black', 'result', 'date']) if (again[key] !== record[key]) wrong.push(`${key} changed when saved: ${again[key]}`)
  if (again.moves.map((m) => m.uci).join() !== record.moves.map((m) => m.uci).join()) wrong.push('the moves changed when saved')
  if (baseMs && again.moves.some((m, i) => Math.abs(m.clockMs - record.moves[i].clockMs) > 100)) wrong.push('a clock time changed when saved')
  return wrong
}

function startStockfish(app) {
  const child = spawn(process.execPath, [`${root}node_modules/stockfish/bin/stockfish-19-single.js`], { stdio: ['pipe', 'pipe', 'ignore'] })
  const transport = { send: (line) => child.stdin.write(`${line}\n`), onLine: () => {}, close: () => child.kill() }
  createInterface({ input: child.stdout }).on('line', (line) => transport.onLine(line))
  const engine = app.createEngine(transport, app.DEPTHS.Normal)
  child.on('exit', () => engine.fail(new Error('Stockfish stopped')))
  process.on('exit', () => child.kill())
  return engine
}
