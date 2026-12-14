import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import { chessgroundDests } from 'chessops/compat'
import { makeFen } from 'chessops/fen'
import { parseSquare } from 'chessops/util'
import type { Color } from 'chessops/types'
import type { Bot, GameRecord, ThinkTime, TimeControl } from '../types'
import { Game } from './game'
import './game.css'

const TIME_CONTROLS: Record<string, TimeControl> = {
  '1+0': { baseMs: 60_000, incrementMs: 0 },
  '3+2': { baseMs: 180_000, incrementMs: 2_000 },
  '5+0': { baseMs: 300_000, incrementMs: 0 },
  '10+0': { baseMs: 600_000, incrementMs: 0 },
  '15+10': { baseMs: 900_000, incrementMs: 10_000 },
}
const RATINGS = Array.from({ length: 21 }, (_, i) => 600 + i * 100)

export interface GameDeps {
  bot: Bot
  thinkTime: ThinkTime
  onGameEnd?: (game: GameRecord) => void
}

const options = (values: (string | number)[], selected: string | number) =>
  values.map((v) => `<option${v === selected ? ' selected' : ''}>${v}</option>`).join('')

function formatClock(ms: number) {
  if (ms < 10_000) return `0:0${(Math.floor(ms / 100) / 10).toFixed(1)}`
  const s = Math.ceil(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function mountGame(root: HTMLElement, deps: GameDeps) {
  root.innerHTML = `
    <div class="game">
      <div>
        <div class="clock" data-id="top"></div>
        <div class="board" data-id="board"></div>
        <div class="clock" data-id="bottom"></div>
      </div>
      <div class="panel">
        <form data-id="setup">
          <label>Your color <select name="color"><option>white</option><option>black</option></select></label>
          <label>Bot rating <select name="elo">${options(RATINGS, 1500)}</select></label>
          <label>Time <select name="time">${options(Object.keys(TIME_CONTROLS), '5+0')}</select></label>
          <button>New game</button>
        </form>
        <p data-id="status" role="status">Loading bot…</p>
        <ol class="moves" data-id="moves"></ol>
        <form data-id="entry">
          <label>Type a move <input name="uci" placeholder="e2e4" autocomplete="off" /></label>
        </form>
        <button data-id="resign" disabled>Resign</button>
      </div>
    </div>
    <dialog data-id="promotion">
      <form method="dialog">
        Promote to
        <button value="q">Queen</button><button value="r">Rook</button>
        <button value="b">Bishop</button><button value="n">Knight</button>
      </form>
    </dialog>`

  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`[data-id="${id}"]`)!
  const setup = el<HTMLFormElement>('setup')
  const entry = el<HTMLFormElement>('entry')
  const resign = el<HTMLButtonElement>('resign')
  const promotion = el<HTMLDialogElement>('promotion')
  const ground = Chessground(el('board'), {
    movable: { free: false, events: { after: (from, to) => void boardMove(from, to) } },
    premovable: { enabled: false },
  })
  let game: Game | undefined
  let reported = false

  function render() {
    if (!game) return
    const { pos, lastMove, record } = game
    ground.set({
      fen: makeFen(pos.toSetup()),
      turnColor: pos.turn,
      check: pos.isCheck(),
      lastMove: lastMove ? [lastMove.slice(0, 2) as Key, lastMove.slice(2, 4) as Key] : [],
      movable: {
        color: game.options.playerColor,
        dests: game.playersTurn ? (chessgroundDests(pos) as Map<Key, Key[]>) : new Map(),
      },
    })
    el('status').textContent = game.over
      ? `${record.result} by ${game.reason}`
      : game.playersTurn ? 'Your move' : 'Bot is thinking…'
    el('moves').innerHTML = record.moves
      .reduce<string[]>((rows, m, i) => {
        if (i % 2) rows[rows.length - 1] += ` ${m.san}`
        else rows.push(m.san)
        return rows
      }, [])
      .map((row) => `<li>${row}</li>`)
      .join('')
    resign.disabled = game.over
    renderClocks()
    if (game.over && !reported) {
      reported = true
      if (promotion.open) promotion.close()
      deps.onGameEnd?.(record)
    }
  }

  function renderClocks() {
    if (!game) return
    const bottom = game.options.playerColor
    const top: Color = bottom === 'white' ? 'black' : 'white'
    el('top').textContent = `Bot ${formatClock(game.timeLeft(top))}`
    el('bottom').textContent = `You ${formatClock(game.timeLeft(bottom))}`
  }

  async function boardMove(from: Key, to: Key) {
    const current = game
    if (!current) return
    let uci: string = from + to
    const isPawn = current.pos.board.getRole(parseSquare(from)!) === 'pawn'
    if (isPawn && (to[1] === '1' || to[1] === '8')) {
      promotion.returnValue = ''
      promotion.showModal()
      await new Promise((done) => promotion.addEventListener('close', done, { once: true }))
      if (current !== game) return
      uci += promotion.returnValue // empty (Escape) is rejected, which puts the pawn back
    }
    if (!current.playerMove(uci)) render()
  }

  function newGame() {
    game?.close()
    if (promotion.open) promotion.close()
    const data = new FormData(setup)
    const playerColor = data.get('color') as Color
    const botElo = Number(data.get('elo'))
    reported = false
    game = undefined
    ground.set({ orientation: playerColor })
    game = new Game(
      // The player's rating is unknown; assume an even match.
      { playerColor, playerElo: botElo, botElo, timeControl: TIME_CONTROLS[data.get('time') as string] },
      deps.bot,
      deps.thinkTime,
      render,
      (error) => (el('status').textContent = `Bot error: ${error}`),
    )
    render()
  }

  setup.addEventListener('submit', (e) => (e.preventDefault(), newGame()))
  entry.addEventListener('submit', (e) => {
    e.preventDefault()
    const input = entry.elements.namedItem('uci') as HTMLInputElement
    if (game?.playerMove(input.value.trim().toLowerCase())) input.value = ''
    else input.select()
  })
  resign.addEventListener('click', () => game?.resign())
  const ticker = setInterval(renderClocks, 100)

  const start = setup.querySelector('button')!
  start.disabled = true
  deps.bot.load().then(
    () => ((start.disabled = false), (el('status').textContent = 'Press New game')),
    (error) => (el('status').textContent = `Could not load the bot: ${error}`),
  )

  /** Call before removing the view. */
  return () => {
    clearInterval(ticker)
    game?.close()
  }
}
