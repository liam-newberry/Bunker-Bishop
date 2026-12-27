import { isStyle, STYLES } from '../bot/style'
import './style.css'
import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import { chessgroundDests } from 'chessops/compat'
import { Chess } from 'chessops/chess'
import { makeFen, parseFen } from 'chessops/fen'
import { makeSquare, parseSquare } from 'chessops/util'
import type { Color } from 'chessops/types'
import { countOf, summarise, youMoved } from '../saved'
import type { HumanBot } from '../bot/bot'
import type { GameRecord, MoveClass, ReviewedMove, TimeControl } from '../types'
import './pause.css'
import { mountCoach } from '../coach/panel'
import { summary } from '../coach/talk'
import { getPref, setPref } from '../prefs'
import { burst, confetti, effectFor, effectsOn, endConfetti } from '../effects/effects'
import { playMove, playSound, unlockSound } from '../sound'
import { barText } from '../review/score'
import { winPercent } from '../review/analyse'
import { icon } from '../review/icons'
import { characterNamed, CHARACTERS, createTalk, momentOf } from '../characters/characters'
import { STARS, type Stars } from '../characters/stars'
import { face } from '../characters/faces'
import '../characters/characters.css'
import { onClosing } from '../closing'
import { CLOCKS, clockOf, gamesOf, opponentElo, opponentName, playable, ratingOf } from '../rated/rating'
import type { Rated } from '../rated/rated'
import { changeText, record as tally } from '../rated/view'
import { chosenControl, CUSTOM, CUSTOM_INCREMENTS, CUSTOM_SECONDS, TIME_CONTROLS, timeLabel } from './controls'
import { botTakesDraw } from './draw'
import { Game, noteClock, notedClock, resumeOptions, type GameOptions } from './game'
import { takenHtml } from './material'
import { setupLine } from './setupLine'
import { openingName } from './opening'
import './opening.css'
import './game.css'
import './controls.css'

export interface GameDeps {
  bot: HumanBot
  onGameEnd?: (game: GameRecord) => void
  /** After each move, so unfinished games can be kept. */
  onMove?: (game: GameRecord) => void
  onReview?: (game: GameRecord) => void
  /** A coached game was saved. */
  onCoached?: (game: GameRecord) => void
  /** Whether that saved game was a coached one. */
  coached?: (game: GameRecord) => Promise<boolean>
  /** The saved game that could be carried on, if any. */
  unfinished?: () => Promise<GameRecord | undefined>
  /** Your Elo. Without it, every game is casual. */
  rated?: Rated
  /** The file a game is saved in. */
  fileOf?: (game: GameRecord) => string | undefined
  /** Whether this game belongs to a tournament. */
  inEvent?: (game: GameRecord) => boolean
  onEvent?: () => void
  /** The engine's score for the side to move, to answer draw offers. */
  judge?: (fen: string) => Promise<number>
}

/** The game while another screen is open: what it waits for, or how it ended. */
export interface Away { text: string; clock?: string; low?: boolean; over?: boolean }

const EASY = 600 // the weakest bot, for a first game
/** Form fields kept between launches. */
const REMEMBERED = ['mode', 'character', 'ratedtime', 'color', 'elo', 'time', 'seconds', 'increment']

/** Better words for some of the values kept in the settings. */
const SAID: Record<string, string> = { Casual: 'Custom bot', Bots: 'Characters' }
const chips = (name: string, values: string[], checked: string) =>
  values
    .map((v) => `<label><input type="radio" name="${name}" value="${v}"${v === checked ? ' checked' : ''} /><span>${SAID[v] ?? v}</span></label>`)
    .join('')

function formatClock(ms: number) {
  if (ms < 10_000) return `0:0${(Math.floor(ms / 100) / 10).toFixed(1)}`
  const s = Math.ceil(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** The grades worth a place in the end-of-game box. */
const SCORED: MoveClass[] = ['brilliant', 'great', 'best', 'mistake', 'miss', 'blunder']

export function mountGame(root: HTMLElement, deps: GameDeps) {
  unlockSound()
  root.innerHTML = `
    <div class="game">
      <div class="evalbar" data-id="evalbar" aria-hidden="true" hidden><div data-id="fill"></div><span data-id="score"></span></div>
      <div class="side" data-id="side">
        <div class="player" data-id="top-row"><span class="avatar" data-id="top-avatar">B</span><span class="id"><span data-id="top-name">Bot</span><span class="material" data-id="top-material"></span></span><q class="say" data-id="say" role="status" hidden></q><span class="clock" data-id="top"></span></div>
        <div class="board" data-id="board"></div>
        <div class="player" data-id="bottom-row"><span class="avatar">Y</span><span class="id"><span data-id="bottom-name">You</span><span class="material" data-id="bottom-material"></span></span><span class="clock" data-id="bottom"></span></div>
      </div>
      <div class="panel">
        <p class="status" data-id="status" role="status">Loading bot…</p>
        <button data-id="reload" hidden>Try again</button>
        <form class="card" data-id="setup">
          <fieldset class="chips seg mode" aria-label="Kind of game">${chips('mode', ['Casual', 'Bots', ...(deps.rated ? ['Rated'] : [])], 'Casual')}</fieldset>
          <div class="summary"><p><b data-id="setup-title"></b><span data-id="setup-details"></span></p><button type="button" data-id="change-setup" aria-expanded="false">Change</button></div>
          <small class="about" data-id="rated-note" hidden>A rated game against a bot, on this device only. Starting another before you finish counts as a loss.</small>
          <button class="primary">Play</button>
          <small class="about" data-id="warning" hidden></small>
          <button type="button" data-id="resume" hidden>Continue last game</button>
          <div class="options" data-id="options" hidden>
          <div class="fields" data-id="rated" hidden>
            <div class="elo clocks">${CLOCKS.map((c) => `<span data-clock="${c}">${c}<b>…</b></span>`).join('')}<small data-id="my-record"></small></div>
            <fieldset class="chips times"><legend>Time</legend>${chips('ratedtime', Object.keys(TIME_CONTROLS).filter((t) => TIME_CONTROLS[t].baseMs), '5+0')}</fieldset>
          </div>
          <div class="fields" data-id="casual">
          <div class="cast" data-id="cast">
            <fieldset aria-label="Opponent">${CHARACTERS.map(({ name, elo }, i) => `<label title="${name}"><input type="radio" name="character" value="${name}" aria-label="${name}, ${elo}"${i ? '' : ' checked'} />${face(name)}<small>${elo}</small><span class="stars" data-stars="${name}"></span></label>`).join('')}</fieldset>
            <div class="about-bot" data-id="cast-about"></div>
            <small data-id="star-total"></small>
          </div>
          <fieldset class="chips seg"><legend>You play</legend>${chips('color', ['White', 'Random', 'Black'], 'Random')}</fieldset>
          <label class="rating">Bot rating <output data-id="elo">1500</output>
            <input type="range" name="elo" min="600" max="2600" step="100" value="1500" />
          </label>
          <label class="style">Personality
            <select name="style">${Object.keys(STYLES).map((s) => `<option>${s}</option>`).join('')}</select>
            <small data-id="style-about"></small>
          </label>
          <label class="check"><input type="checkbox" name="coach" /> Coach me (no clock)</label>
          <fieldset class="chips times" data-id="times"><legend>Time</legend>${chips('time', [...Object.keys(TIME_CONTROLS), CUSTOM], '5+0')}</fieldset>
          <div class="custom" data-id="custom" hidden>
            <label class="rating">Clock <output data-id="custom-clock"></output>
              <input type="range" name="seconds" min="0" max="${CUSTOM_SECONDS.length - 1}" value="8" aria-label="Starting time" />
            </label>
            <label class="rating">Per move <output data-id="custom-extra"></output>
              <input type="range" name="increment" min="0" max="${CUSTOM_INCREMENTS.length - 1}" value="0" aria-label="Extra time per move" />
            </label>
          </div>
          </div>
          </div>
        </form>
        <div data-id="coach" hidden></div>
        <div class="card" data-id="live" hidden>
          <p class="opening" data-id="opening"></p>
          <ol class="moves" data-id="moves"></ol>
          <div class="arrows">
            <button data-id="back" aria-label="Previous move">‹</button>
            <button data-id="forward" aria-label="Next move">›</button>
          </div>
          <div class="arrows extra">
            <button data-id="flip">Flip board</button>
            <button data-id="draw">Offer draw</button>
            <button data-id="pause">Pause</button>
          </div>
          <button data-id="resign">Resign</button>
        </div>
      </div>
    </div>
    <dialog data-id="promotion">
      <form method="dialog" class="cg-wrap promote">
        ${[['q', 'queen'], ['r', 'rook'], ['b', 'bishop'], ['n', 'knight']]
          .map(([v, role]) => `<button value="${v}" aria-label="${role}"><piece class="${role} white"></piece></button>`)
          .join('')}
      </form>
    </dialog>
    <dialog data-id="over" class="over">
      <h2 data-id="over-title"></h2>
      <p data-id="over-why"></p>
      <p class="last-word" data-id="last-word" hidden></p>
      <p class="change" data-id="change" hidden></p>
      <div class="scorecard" data-id="scorecard" aria-live="polite"></div>
      <form method="dialog">
        <button class="primary" value="next" data-id="next" hidden>New opponent</button>
        <button class="primary" value="event" data-id="event" hidden>Back to the tournament</button>
        <button value="rematch" data-id="rematch">Rematch</button>
        <button value="review" data-id="review">Review game</button>
        <button value="">Close</button>
      </form>
    </dialog>`

  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`[data-id="${id}"]`)!
  const setup = el<HTMLFormElement>('setup')
  const resign = el<HTMLButtonElement>('resign')
  const begin = setup.querySelector<HTMLButtonElement>('button.primary')!
  const promotion = el<HTMLDialogElement>('promotion')
  const ground = Chessground(el('board'), {
    movable: { free: false, events: { after: (from, to) => void boardMove(from, to) } },
    // Moves clicked while the bot thinks are kept and played on your turn.
    premovable: { enabled: true },
  })
  const styleBox = setup.elements.namedItem('style') as HTMLSelectElement
  const savedStyle = getPref('style')
  if (isStyle(savedStyle)) styleBox.value = savedStyle
  const style = () => (isStyle(styleBox.value) ? styleBox.value : 'Human')
  const aboutStyle = () => (el('style-about').textContent = STYLES[style()])
  aboutStyle()
  styleBox.addEventListener('change', () => {
    setPref('style', style())
    aboutStyle()
  })
  let game: Game | undefined
  let reported = false
  let botStars: Stars = {} // won from each named bot
  let movesSeen = 0
  let failed = '' // why the bot stopped; the game is then over for good
  let asked = 0 // only the newest look for a game to continue counts
  /** How many moves the board shows while looking back; undefined follows the game. */
  let viewing: number | undefined
  const over = el<HTMLDialogElement>('over')
  const resume = el<HTMLButtonElement>('resume')
  let waiting: GameRecord | undefined
  let waitingCoached = false
  let ready = false
  let warned = false
  let offeredAt = -10
  let away = false // another screen is open
  let rested = false // paused for that alone
  let result: (() => void) | undefined // shows how the game ended, once you are back
  let note = '' // the bot's answer to a draw offer, until the next move
  const draw = el<HTMLButtonElement>('draw')
  const pause = el<HTMLButtonElement>('pause')
  pause.addEventListener('click', () => game?.pause(!game.paused))
  const coach = mountCoach(el('coach'), ground, () => game?.takeBack(), () => renderGrades())
  const coachBox = setup.elements.namedItem('coach') as HTMLInputElement
  coachBox.checked = getPref('coach') === 'on'
  // The form opens the way it was last left.
  for (const name of REMEMBERED) {
    const saved = getPref(`setup-${name}`)
    const field = setup.elements.namedItem(name)
    if (saved === undefined) continue
    if (field instanceof HTMLInputElement) field.value = saved
    else if (field instanceof RadioNodeList && [...field].some((f) => (f as HTMLInputElement).value === saved)) field.value = saved
  }
  /** The clock the form asks for now. */
  function formControl() {
    const data = new FormData(setup)
    if (coaching()) return TIME_CONTROLS['No clock']
    return chosenControl(String(data.get('time')), Number(data.get('seconds')), Number(data.get('increment')))
  }
  const mode = () => new FormData(setup).get('mode')
  const ratedMode = () => !!deps.rated && mode() === 'Rated'
  /** The named bot picked on the form, in that mode. */
  const picked = () => (mode() === 'Bots' ? characterNamed(new FormData(setup).get('character')) : undefined)
  /** Named bots are never coached, whatever the hidden box says. */
  const coaching = () => coachBox.checked && !picked()
  const ratedControl = () => TIME_CONTROLS[String(new FormData(setup).get('ratedtime'))] ?? TIME_CONTROLS['5+0']
  /** Your Elo on this clock, once it is loaded. */
  const myElo = (control: TimeControl) => deps.rated?.ledger && ratingOf(deps.rated.ledger, clockOf(control))
  const opponent = () => game?.options.rated?.name ?? game?.options.character
  let talk: ReturnType<typeof createTalk> | undefined
  /** Shows a remark beside the bot's name, or clears it. The words are our own. */
  function say(words?: string) {
    const bubble = el('say')
    bubble.hidden = !words
    bubble.textContent = words ?? ''
    bubble.getAnimations().forEach((a) => (a.cancel(), a.play())) // it fades by itself; start over
  }
  const avatar = (character?: string, letter = 'B') => {
    if (character) el('top-avatar').innerHTML = face(character)
    else el('top-avatar').textContent = letter.toUpperCase()
  }
  const untimed = () => !!game && !game.options.timeControl.baseMs

  function render() {
    if (!game || failed) return
    rest()
    const { record } = game
    // Moves were taken back.
    if (record.moves.length < movesSeen) {
      movesSeen = record.moves.length
      viewing = undefined
      note = ''
      offeredAt = -10
      ground.cancelPremove()
      ground.selectSquare(null)
      keepMove()
    }
    // A new move jumps the board back to the game.
    const moved = record.moves.length > movesSeen
    if (moved) (viewing = undefined), (note = '')
    const live = viewing === undefined
    const shown = viewing ?? record.moves.length
    const pos = live ? game.pos : Chess.fromSetup(parseFen(record.moves[shown].fenBefore).unwrap()).unwrap()
    const last = live ? game.lastMove : record.moves[shown - 1]?.uci
    ground.set({
      fen: makeFen(pos.toSetup()),
      turnColor: pos.turn,
      viewOnly: false,
      premovable: { enabled: live && !game.over },
      check: pos.isCheck(),
      lastMove: last ? [last.slice(0, 2) as Key, last.slice(2, 4) as Key] : [],
      movable: {
        color: live ? game.options.playerColor : undefined,
        dests: live && game.playersTurn ? (chessgroundDests(pos) as Map<Key, Key[]>) : new Map(),
      },
    })
    // A paused game would refuse it, and it would be lost. It is played once the game goes on.
    if (live && game.playersTurn && !game.paused) ground.playPremove()
    else if (game.over) ground.cancelPremove()
    setup.hidden = !game.over
    pause.hidden = game.over || untimed() || !!game.options.rated
    pause.disabled = !game.playersTurn
    pause.title = game.playersTurn ? '' : 'You can pause on your turn'
    pause.textContent = game.paused ? 'Carry on' : 'Pause'
    draw.disabled = game.paused
    // The pieces are hidden during a break, so it can't be used to think.
    el('board').classList.toggle('paused', game.paused)
    el('live').hidden = false
    el('status').textContent = game.over
      ? `${record.result} by ${game.reason}`
      : (game.paused && 'Paused') || note || (game.playersTurn ? 'Your move' : `${opponent() ?? 'Bot'} is thinking…`)
    el<HTMLButtonElement>('back').disabled = shown === 0
    el<HTMLButtonElement>('forward').disabled = live
    resign.hidden = draw.hidden = game.over
    if (moved || game.over) sure(false)
    const bottom = game.options.playerColor
    for (const [row, color] of [['top', bottom === 'white' ? 'black' : 'white'], ['bottom', bottom]] as const) {
      el(`${row}-material`).innerHTML = takenHtml(pos.board, color)
    }
    renderClocks()
    if (moved) {
      movesSeen = record.moves.length
      playMove(record.moves[movesSeen - 1].san)
      flourish()
      if (!game.over) {
        keepMove()
        const words = talk?.(momentOf(record, bottom === 'white' ? 'black' : 'white'), movesSeen)
        if (words) say(words)
      }
    }
    coach.update(game.options.coach ? game : undefined, shown)
    renderGrades()
    if (game.over && !reported) {
      reported = true
      asked++ // a look for a game to carry on may still have found this one
      noteTime()
      if (promotion.open) promotion.close()
      const counted = game.options.rated && deps.rated?.finished(record)
      const inEvent = !!deps.inEvent?.(record) // asked first: the end settles it
      deps.onGameEnd?.(record)
      if (game.options.coach) deps.onCoached?.(record)
      const mine = game.options.playerColor === 'white' ? '1-0' : '0-1'
      el('over-title').textContent = record.result === '1/2-1/2' ? 'Draw' : record.result === mine ? 'You won' : 'You lost'
      el('over-why').textContent = `by ${game.reason}`
      const { character } = game.options
      const words = talk?.(momentOf(record, game.options.playerColor === 'white' ? 'black' : 'white'), movesSeen)
      el('last-word').hidden = !words
      if (character && words) el('last-word').innerHTML = `${face(character)}<q>${words}</q>` // both are our own
      say(words)
      scorecard(record, 0)
      const isRated = !!game.options.rated
      el('next').hidden = !isRated
      el('event').hidden = !inEvent
      el('rematch').hidden = inEvent
      el('review').hidden = !youMoved(record)
      // After a coached game, going over it comes first.
      el('rematch').classList.toggle('primary', !isRated && !game.options.coach)
      el('review').classList.toggle('primary', !!game.options.coach)
      const change = el('change')
      change.hidden = !isRated
      change.className = `change ${!counted || !counted.change ? '' : counted.change > 0 ? 'up' : 'down'}`
      change.innerHTML = counted
        ? `${counted.clock ?? ''} Elo <b>${counted.rating}</b> <span>${changeText(counted.change)}</span>`
        : 'You had not moved yet, so your Elo stays the same.'
      if (isRated) showSetup()
      // Never open it on a hidden screen: it would block the page unseen.
      const ended = game
      const won = record.result === mine
      const open = () => {
        if (game !== ended || over.open) return
        if (root.hidden || document.querySelector('dialog[open]')) return void (result = open)
        result = undefined
        over.returnValue = ''
        over.showModal()
        if (won) confetti()
      }
      // A moment to see the final position first.
      if (effectsOn() && moved) setTimeout(open, 900)
      else open()
    }
  }

  /** Your accuracy and grades in the end-of-game box, or how far the check has got (0 to 1). */
  function scorecard(record: GameRecord, found: ReviewedMove[] | number | undefined) {
    if (record !== game?.record) return // another game has begun
    const box = el('scorecard')
    const accuracy = Array.isArray(found) ? summarise(record, found).accuracy : undefined
    box.hidden = found === undefined || !youMoved(record)
    box.setAttribute('aria-busy', String(!Array.isArray(found))) // read out the result, not every step
    // Our own icons, words and numbers only, so safe as HTML.
    box.innerHTML = Array.isArray(found) && accuracy === undefined
      ? `<p>${summary(found, record.moves[0].fenBefore.split(' ')[1] === (record.white === 'You' ? 'w' : 'b') ? 0 : 1)}</p>`
      : Array.isArray(found)
      ? `<p><b>${accuracy?.toFixed(1)}%</b> accuracy</p><ul>${SCORED.map((cls) => {
          const n = countOf(record, found, cls)
          return `<li${n ? '' : ' class="none"'}>${icon(cls)}<b>${n}</b><span>${cls}</span></li>`
        }).join('')}</ul>`
      : `<p>Checking your moves… ${Math.round((found ?? 0) * 100)}%</p><progress max="1" value="${found ?? 0}"></progress>`
  }

  /** The burst that goes with the newest move. */
  function flourish() {
    const last = game?.record.moves[movesSeen - 1]
    const effect = last && effectFor(last.san)
    if (!game || !last || !effect) return
    // Mate happens at the king, not where the piece landed.
    const king = effect === 'mate' ? game.pos.board.kingOf(game.pos.turn) : undefined
    burst(el('board'), king === undefined ? last.uci.slice(2, 4) : makeSquare(king), effect, ground.state.orientation === 'black')
  }

  /** The move list, and in coach games the move grades and the eval bar. */
  function renderGrades() {
    if (!game) return
    const coached = !!game.options.coach
    const { moves } = game.record
    const shown = viewing ?? moves.length
    const live = viewing === undefined
    el('opening').textContent = openingName(moves, shown, makeFen(game.pos.toSetup()))
    // SAN is generated by chessops from legal moves, and the icons are ours, so both are safe as HTML.
    // A game begun from a position can start with Black, or at move 23.
    const [, turn, , , , number] = moves[0]?.fenBefore.split(' ') ?? []
    const shift = turn === 'b' ? 1 : 0
    const first = Number(number) || 1
    el('moves').innerHTML = (shift ? `<li>${first}.</li><span>…</span>` : '') + moves
      .map((m, i) => {
        const cls = coached ? coach.gradeOf(i) : undefined
        const san = `<span${!live && i === shown - 1 ? ' class="shown"' : ''}${cls ? ` title="${cls}"` : ''}>${m.san}${cls ? ` ${icon(cls)}` : ''}</span>`
        const half = i + shift
        return half % 2 ? san : `<li>${first + half / 2}.</li>${san}`
      })
      .join('')
    if (live) el('moves').scrollTop = el('moves').scrollHeight
    else el('moves').querySelector('.shown')?.scrollIntoView({ block: 'nearest' })
    el('evalbar').hidden = !coached
    if (!coached) return
    const cp = coach.score(shown)
    el('fill').style.height = `${winPercent(cp)}%`
    el('score').textContent = barText(cp)
    // White's share grows from White's side of the board.
    const whiteBelow = (game.options.playerColor === 'white') !== el('side').classList.contains('flipped')
    el('evalbar').classList.toggle('flipped', !whiteBelow)
  }

  function keepMove() {
    if (!game) return
    deps.onMove?.(game.record)
    if (game.options.rated) deps.rated?.moved(game.record, game.options.rated.name, game.options.botElo)
    if (game.options.coach) deps.onCoached?.(game.record)
  }

  /** Runs ten times a second, so it touches the page only where something changed. */
  function renderClocks() {
    if (!game) return
    const bottom = game.options.playerColor
    const top: Color = bottom === 'white' ? 'black' : 'white'
    // One warning when the player's own time runs short: a tenth of it, at most 30 s.
    const short = Math.min(30_000, game.options.timeControl.baseMs / 10)
    for (const [id, color] of [['top', top], ['bottom', bottom]] as const) {
      const [clock, row, left] = [el(id), el(`${id}-row`), game.timeLeft(color)]
      if (clock.hidden !== untimed()) clock.hidden = untimed()
      const text = formatClock(left)
      if (clock.textContent !== text) clock.textContent = text
      const states = { active: !game.over && game.pos.turn === color, low: !game.over && !untimed() && left < short }
      for (const [name, on] of Object.entries(states)) {
        const node = name === 'low' ? clock : row
        if (node.classList.contains(name) !== on) node.classList.toggle(name, on)
      }
    }
    if (!warned && !game.over && game.playersTurn && !untimed() && game.timeLeft(bottom) < short) {
      warned = true
      playSound('low')
    }
  }

  /** Looks at an earlier position, or a later one. Nothing is taken back. */
  function look(to: number) {
    if (!game) return
    const total = game.record.moves.length
    const next = Math.max(0, Math.min(total, to))
    const before = viewing ?? total
    if (next === before) return
    viewing = next === total ? undefined : next
    ground.selectSquare(null)
    if (next > before) playMove(game.record.moves[next - 1].san)
    render()
  }
  const step = (by: number) => game && look((viewing ?? game.record.moves.length) + by)

  function onKey(event: KeyboardEvent) {
    // Not while another screen is up, a dialog is open, or a slider or choice has the keys.
    if (root.hidden || document.querySelector('dialog[open]')) return
    // A slider, menu or choice that can be seen keeps its arrow keys.
    const field = event.target
    if ((field instanceof HTMLInputElement || field instanceof HTMLSelectElement) && field.offsetParent) return
    if (event.metaKey || event.ctrlKey || event.altKey || !game) return
    if (event.key === 'ArrowLeft') step(-1)
    else if (event.key === 'ArrowRight') step(1)
    else if (event.key === 'ArrowUp') look(0)
    else if (event.key === 'ArrowDown') look(Infinity)
    else return
    event.preventDefault()
  }
  document.addEventListener('keydown', onKey)
  el('back').addEventListener('click', () => step(-1))
  el('forward').addEventListener('click', () => step(1))

  async function offerDraw() {
    const current = game
    if (!current || current.over || !deps.judge) return
    if (!current.playersTurn) {
      note = 'Offer a draw on your turn.'
      return render()
    }
    const ply = current.record.moves.length
    if (ply - offeredAt < 10) {
      note = 'Wait a few moves before asking again.'
      return render()
    }
    offeredAt = ply
    draw.disabled = true
    try {
      const cp = await deps.judge(makeFen(current.pos.toSetup()))
      if (current !== game || current.over || current.record.moves.length !== ply) return
      const botCp = current.playersTurn ? -cp : cp
      if (botTakesDraw(botCp, ply)) current.agreeDraw()
      else note = `${opponent() ?? 'The bot'} says no to a draw.`
    } catch {
      if (current === game) note = 'The bot could not answer.'
    } finally {
      if (current === game) {
        draw.disabled = false
        render()
      }
    }
  }
  draw.addEventListener('click', () => void offerDraw())
  el('flip').addEventListener('click', () => flip())
  function flip(to = !el('side').classList.contains('flipped')) {
    el('side').classList.toggle('flipped', to)
    const color = game?.options.playerColor ?? 'white'
    ground.set({ orientation: to ? (color === 'white' ? 'black' : 'white') : color })
    renderGrades()
  }

  async function boardMove(from: Key, to: Key) {
    const current = game
    if (!current) return
    let uci: string = from + to
    const isPawn = current.pos.board.getRole(parseSquare(from)!) === 'pawn'
    if (isPawn && (to[1] === '1' || to[1] === '8')) {
      // A queued move can fire while another screen is up; a pop-up there would be unseen.
      if (root.hidden) return render()
      promotion.returnValue = ''
      for (const piece of promotion.querySelectorAll('piece')) {
        piece.classList.remove('white', 'black')
        piece.classList.add(current.options.playerColor)
      }
      promotion.showModal()
      await new Promise((done) => promotion.addEventListener('close', done, { once: true }))
      if (current !== game) return
      uci += promotion.returnValue // empty (Escape) is rejected, which puts the pawn back
    }
    if (!current.playerMove(uci)) render()
  }

  /** A rated game against someone new, near your Elo. */
  function newOpponent(timeControl: TimeControl) {
    const rating = myElo(timeControl)
    if (rating === undefined) return
    start({
      playerColor: Math.random() < 0.5 ? 'white' : 'black',
      playerElo: playable(rating),
      botElo: opponentElo(rating),
      timeControl,
      style: 'Human', // the others play stronger or weaker than their number
      rated: { name: opponentName(), rating },
    })
  }

  /** A casual game waits while you look at another screen. Not a rated one, where that would be extra time. */
  function rest() {
    if (!game || game.options.rated || untimed()) return
    if (away && !game.paused && game.playersTurn) {
      rested = true // first: pausing draws the page, which comes back here
      game.pause(true)
    } else if (!away && rested) {
      rested = false
      game.pause(false)
    }
  }

  function newGame() {
    if (ratedMode() && !from) return newOpponent(ratedControl())
    const data = new FormData(setup)
    const choice = data.get('color') as string
    const playerColor = (choice === 'Random' ? (Math.random() < 0.5 ? 'White' : 'Black') : choice).toLowerCase() as Color
    const character = picked()
    const botElo = character?.elo ?? Number(data.get('elo'))
    // The player's rating is unknown; assume an even match.
    const timeControl = formControl()
    start({ playerColor, playerElo: botElo, botElo, timeControl, coach: coaching(), ...(character && { character: character.name, style: character.style }) })
  }

  let from: string | undefined // where the game being set up begins

  /** Starts a game from this position with the form's bot and clock. You take the side to move. */
  function playFrom(fen: string): string | undefined {
    const problem = busy()
    if (problem) return problem
    from = fen
    newGame()
    from = undefined
  }

  /** Why another game can't start now, if it can't. */
  function busy(): string | undefined {
    if (!ready) return 'The bot is still loading.'
    if (game && !game.over && !failed) return 'Finish or resign your current game first.'
    if (deps.rated?.ledger?.pending) return 'Finish your rated game first.'
  }

  /** A game with a named bot, new or carried on. Check `busy` first. */
  function playNamed(name: string, playerColor: Color, timeControl: TimeControl, saved?: GameRecord): GameRecord | undefined {
    const character = characterNamed(name)
    if (!character) return
    start({ playerColor, playerElo: character.elo, botElo: character.elo, timeControl, character: character.name, style: character.style }, saved)
    return game?.record
  }

  function start(options: GameOptions, saved?: GameRecord) {
    if (from) options = { ...options, startFen: from, playerColor: from.split(' ')[1] === 'b' ? 'black' : 'white' }
    game?.close()
    rested = false
    result = undefined
    // Leaving an unfinished rated game for another one loses it.
    if (!saved || !options.rated) deps.rated?.forfeit()
    // A rematch or a saved game brings its own; a new game takes the form's.
    options = { ...options, style: options.style ?? style() }
    if (promotion.open) promotion.close()
    if (over.open) over.close()
    reported = false
    movesSeen = saved?.moves.length ?? 0
    viewing = undefined
    failed = ''
    draw.disabled = false
    asked++
    game = undefined
    // Only the newest game can be carried on, so one remembered style is enough.
    setPref('playing-style', options.style ?? 'Human')
    waiting = undefined
    warned = false
    offeredAt = -10
    note = ''
    el('side').classList.remove('flipped')
    resume.hidden = true
    el('top-material').textContent = el('bottom-material').textContent = ''
    coach.update(undefined)
    el('evalbar').hidden = true
    ground.cancelPremove()
    ground.selectSquare(null)
    ground.set({ orientation: options.playerColor })
    const { rated } = options
    const character = characterNamed(options.character)
    talk = character && createTalk(character)
    say(saved ? undefined : talk?.('hello', 0))
    avatar(character?.name, rated?.name[0])
    el('bottom-name').textContent = rated ? `You (${rated.rating})` : 'You'
    el('warning').hidden = true
    el('top-name').textContent = `${rated?.name ?? character?.name ?? 'Bot'} (${options.botElo})${!character && options.style && options.style !== 'Human' ? ` · ${options.style}` : ''}`
    game = new Game(
      options,
      deps.bot,
      render,
      (error) => {
        failed = String(error)
        el('status').textContent = `Bot error: ${error}${options.rated ? '. Your Elo stays the same.' : ''}`
        if (options.rated) deps.rated?.cancel()
        // The game is dead: offer a new one.
        setup.hidden = false
        el('resign').hidden = pause.hidden = true
        ground.cancelPremove()
        ground.set({ viewOnly: true })
        coach.update(undefined)
      },
      saved,
      saved && notedClock(getPref('clocks'), deps.fileOf?.(saved) ?? '', saved),
    )
    render()
  }

  const playingRated = () => !!game?.options.rated && !game.over && !failed

  /** Shows the Continue button when there is a game to carry on and none running. Says whether it could look. */
  async function refresh() {
    const mine = ++asked
    // Not during a rated game: its result isn't in yet.
    if (deps.rated && !playingRated()) {
      await deps.rated.refresh().catch((error) => (el('my-record').textContent = `Could not load: ${error}`))
      showSetup()
    }
    let looked = true
    const found = await deps.unfinished?.().catch(() => void (looked = false))
    const wasCoached = !!found && !!(await deps.coached?.(found).catch(() => false))
    if (mine !== asked || (game && !game.over && !failed)) return false
    waiting = found && resumeOptions(found) ? found : undefined
    waitingCoached = wasCoached
    resume.hidden = !ready || !waiting
    const rival = waiting && deps.rated?.pendingFor(waiting)
    resume.textContent = rival ? 'Continue rated game' : 'Continue last game'
    el('warning').hidden = !rival
    if (rival) el('warning').textContent = `Your game with ${rival.opponent} isn't over.${rival.idle ? '' : ' A new game counts as a loss.'}`
    return looked
  }

  resume.addEventListener('click', async () => {
    // It may have ended or been deleted since it was found.
    waiting = undefined
    await refresh()
    const saved = waiting as GameRecord | undefined
    const options = saved && resumeOptions(saved)
    if (!options || (game && !game.over && !failed)) return
    try {
      const rival = deps.rated?.pendingFor(saved)
      const rating = myElo(options.timeControl)
      if (rival && rating !== undefined) return start({ ...options, playerElo: playable(rating), style: 'Human', rated: { name: rival.opponent, rating } }, saved)
      const playing = getPref('playing-style')
      start({ ...options, coach: waitingCoached, style: options.style ?? (isStyle(playing) ? playing : 'Human') }, saved)
    } catch (error) {
      el('status').textContent = String(error)
    }
  })
  over.addEventListener('close', () => {
    endConfetti()
    if (!game) return
    const { options, record } = game
    if (over.returnValue === 'review') deps.onReview?.(record)
    else if (over.returnValue === 'event') deps.onEvent?.()
    else if (over.returnValue === 'next') newOpponent(options.timeControl)
    else if (over.returnValue === 'rematch') {
      const rating = myElo(options.timeControl) ?? 0
      // Same bot and clock, other colour.
      start({
        ...options,
        playerColor: options.playerColor === 'white' ? 'black' : 'white',
        ...(options.rated && { playerElo: playable(rating), rated: { ...options.rated, rating } }),
      })
    }
  })

  /** Who the picked bot is, and the stars to win from it. All our own words. */
  function aboutBot() {
    const character = picked()
    if (!character) return
    const open = el('cast-about').querySelector('details')?.open
    const total = Object.values(botStars).flat().filter((s) => s.have).length
    const won = (botStars[character.name] ?? []).filter((s) => s.have).length
    const goals = (botStars[character.name] ?? []).map((s) => `<li${s.have ? ' class="won"' : ''} aria-label="${s.about}: ${s.have ? 'done' : 'not yet'}">${s.about}</li>`)
    el('cast-about').innerHTML = `<b>${character.name}</b> <span>${character.elo} · ${character.style}</span><br>${character.about}<details${open ? ' open' : ''}><summary>${won} of ${goals.length} stars won · ${total} of ${STARS} in all</summary><ul>${goals.join('')}</ul></details>`
  }

  /** Matches the rest of the page to the form. */
  function showSetup() {
    const data = new FormData(setup)
    const isRated = ratedMode()
    const ledger = deps.rated?.ledger
    const timeControl = isRated ? ratedControl() : formControl()
    el('rated').hidden = !isRated
    el('casual').hidden = isRated
    const character = picked()
    el('casual').classList.toggle('named', !!character)
    aboutBot()
    begin.textContent = isRated ? 'Find opponent' : 'Play'
    el('rated-note').hidden = !isRated
    const line = setupLine({
      name: character?.name, elo: character?.elo ?? Number(data.get('elo')), style: style(), color: String(data.get('color')), coach: coaching(), control: timeControl,
      ...(isRated && { rated: { clock: clockOf(timeControl), rating: myElo(timeControl) } }),
    })
    el('setup-title').textContent = line.title
    el('setup-details').textContent = line.details
    begin.disabled = !ready || (isRated && !ledger)
    if (ledger) {
      const clock = clockOf(timeControl)
      for (const c of CLOCKS) {
        const box = setup.querySelector<HTMLElement>(`[data-clock=${c}]`)!
        box.classList.toggle('on', c === clock)
        box.querySelector('b')!.textContent = String(ratingOf(ledger, c))
      }
      el('my-record').textContent = `${clock}: ${tally(gamesOf(ledger, clock))}`
    }
    el('elo').textContent = String(data.get('elo'))
    el('times').hidden = coaching()
    el('custom').hidden = coaching() || data.get('time') !== CUSTOM
    el('custom-clock').textContent = timeLabel(timeControl.baseMs)
    el('custom-extra').textContent = `+${timeLabel(timeControl.incrementMs)}`
    if (game) return
    avatar(character?.name)
    el('top-name').textContent = character ? `${character.name} (${character.elo})` : 'Bot'
    el('top').hidden = el('bottom').hidden = !timeControl.baseMs
    el('top').textContent = el('bottom').textContent = formatClock(timeControl.baseMs)
  }
  function remember() {
    setPref('coach', coachBox.checked ? 'on' : 'off')
    const data = new FormData(setup)
    for (const name of REMEMBERED) setPref(`setup-${name}`, String(data.get(name)))
  }
  setup.addEventListener('input', () => {
    showSetup()
    remember()
  })
  function unfold(on: boolean) {
    el('options').hidden = !on
    el('change-setup').textContent = on ? 'Hide options' : 'Change'
    el('change-setup').setAttribute('aria-expanded', String(on))
  }
  el('change-setup').addEventListener('click', () => unfold(!!el('options').hidden))
  // Open the first time, so nobody meets a bot they did not choose.
  unfold(getPref('setup-mode') === undefined)
  setup.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (deps.rated?.unsure) {
      // A new game would give up a rated one that may have ended already, even with a win.
      await refresh()
      if (deps.rated.unsure) return void (el('status').textContent = 'Your last rated game could not be read just now. Try again in a moment.')
      if (deps.rated.ledger?.pending || (game && !game.over && !failed)) return // now the warning shows
    }
    remember()
    unfold(false)
    newGame()
  })
  let doubt: ReturnType<typeof setTimeout> | undefined
  /** Asks once more, on the same button, for a few seconds. */
  function sure(asking: boolean) {
    clearTimeout(doubt)
    resign.classList.toggle('asking', asking)
    resign.textContent = asking ? 'Press again to resign' : 'Resign'
    if (asking) doubt = setTimeout(sure, 4000, false)
  }
  resign.addEventListener('click', () => {
    if (!resign.classList.contains('asking')) return sure(true)
    sure(false)
    game?.resign()
  })
  const ticker = setInterval(renderClocks, 100)
  function noteTime() {
    const file = game && deps.fileOf?.(game.record)
    if (game && file && !failed && !untimed()) setPref('clocks', noteClock(getPref('clocks'), file, game.record, game.over ? undefined : game.timeLeft(game.pos.turn)))
  }
  const noter = setInterval(noteTime, 1000)
  const noLongerClosing = onClosing(noteTime)

  showSetup()
  const loaded = deps.bot.load()
  loaded.then(
    () => {
      ready = true
      showSetup()
      el('status').textContent = 'Ready to play'
      resume.hidden = !waiting
    },
    (error) => {
      el('status').textContent = 'The bot could not be loaded.'
      el('status').title = String(error)
      el('reload').hidden = false
    },
  )

  el('reload').addEventListener('click', () => location.reload()) // without the bot no game can be going on

  void refresh()

  /** A first game for someone new: the weakest bot, no clock, and the coach. What you chose on the form stays. */
  async function first() {
    await loaded
    // Only once it is certain that no game is waiting: that one is on this screen, to carry on.
    if (!(await refresh()) || waiting || deps.rated?.unsure || busy() || away) return
    if (getPref('setup-mode') === undefined) {
      // Nothing chosen yet, so the game after this one is an easy one too, instead of a sudden 1500 with a clock.
      ;(setup.elements.namedItem('time') as RadioNodeList).value = 'No clock'
      ;(setup.elements.namedItem('elo') as HTMLInputElement).value = String(EASY)
      showSetup()
      remember()
      unfold(false)
    }
    start({ playerColor: 'white', playerElo: EASY, botElo: EASY, timeControl: { baseMs: 0, incrementMs: 0 }, coach: true })
  }

  /** Shows the stars won from each named bot. */
  function showStars(all: Stars) {
    botStars = all
    for (const [name, list] of Object.entries(all)) {
      const row = setup.querySelector<HTMLElement>(`[data-stars="${name}"]`)
      const count = list.filter((s) => s.have).length
      if (!row) continue
      row.innerHTML = list.map((_, i) => `<i${i < count ? ' class="won"' : ''}>★</i>`).join('')
      row.setAttribute('aria-label', `${count} of ${list.length} stars`)
    }
    aboutBot()
  }

  return {
    refresh,
    first: () => void first().catch(() => {}), // a bot that can't load says so itself
    /** A rated game is on the board and not over. */
    playingRated,
    scorecard,
    stars: showStars,
    /** Returns why it can't, if it can't. */
    playFrom,
    busy,
    /** Chooses a named bot on the form. Returns why it can't, if it can't. */
    pick(name: string): string | undefined {
      if (game && !game.over && !failed) return 'Finish or resign your current game first.'
      for (const [field, value] of [['mode', 'Bots'], ['character', name]]) setup.querySelector<HTMLInputElement>(`[name="${field}"][value="${value}"]`)?.click()
    },
    playNamed,
    /** The game on the board, if it is not over. */
    current: () => (game && !game.over && !failed ? game.record : undefined),
    /** Call when this screen opens or closes. */
    here(on: boolean) {
      away = !on
      rest()
      if (on) result?.()
    },
    /** For the sidebar, while another screen is open. */
    away(): Away | undefined {
      if (!game || failed) return
      if (game.over) return result && { text: `${el('over-title').textContent} ${el('over-why').textContent}`, over: true }
      const clock = untimed() ? undefined : formatClock(game.timeLeft(game.options.playerColor))
      return { text: game.paused ? 'Game paused' : game.playersTurn ? 'Your move' : `${opponent() ?? 'Bot'} is thinking`, clock, low: el('bottom').classList.contains('low') }
    },
    /** Call before removing the view. */
    close() {
      clearTimeout(doubt)
      clearInterval(ticker)
      clearInterval(noter)
      noLongerClosing()
      document.removeEventListener('keydown', onKey)
      game?.close()
      coach.close()
    },
  }
}
