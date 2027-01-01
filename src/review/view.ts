import { bubbleHtml, mountBubble } from '../coach/bubble'
import { comment, summary } from '../coach/talk'
import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import type { GameRecord, MoveClass, ReviewedMove } from '../types'
import { labelOf, type Label } from './classify'
import { barText } from './score'
import { winPercent, type Evidenced } from './analyse'
import { Chess, normalizeMove } from 'chessops/chess'
import { chessgroundDests } from 'chessops/compat'
import { INITIAL_BOARD_FEN, makeFen, parseFen } from 'chessops/fen'
import { makeSanAndPlay } from 'chessops/san'
import { parseSquare, parseUci } from 'chessops/util'
import { copyText } from '../clipboard'
import { getPref, setPref } from '../prefs'
import { toPgn } from '../pgn/pgn'
import { explain, lineSan, praise } from './explain'
import { createLive } from './live'
import { mountLines } from './linesView'
import { takenHtml } from '../game/material'
import { askPromotion } from '../promote'
import { playMove, playSound } from '../sound'
import { icon, iconShapes } from './icons'
import { createOdds } from './odds'
import { gameAccuracy } from './accuracy'
import { findable, type Finds } from './finds'
import { gameRatings, MIN_MOVES, type Ratings, type Scale } from './rating'
import { phaseGrades } from './phases'
import { mountTimes } from './timesView'
import { solves } from './retry'
import { chance, takeaway, type Moment, type Takeaway } from './takeaway'
import { createReview } from './review'
import { cardOf } from './card'
import { showShare } from './shareView'
import { faceOf } from '../characters/faces'
import { botOf, mySide as sideOf, outcome, titleOf } from '../saved'
import { chosenDepth } from './store'
import './review.css'

/** The moves worth stopping at. */
const KEY: MoveClass[] = ['brilliant', 'great', 'mistake', 'miss', 'blunder']
/** Every grade, best to worst. Those not in KEY show only with the details. */
const ALL: Label[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'forced', 'inaccuracy', 'mistake', 'miss', 'blunder']

/** Draws the review into `root`. Call the returned function before removing it. */
export function mountReview(
  root: HTMLElement,
  game: GameRecord,
  /** Called with a fresh review, not with one that was kept. */
  onDone?: (reviewed: ReviewedMove[], depth: number) => void,
  /** Finds the review kept from last time, if it looked this deep. */
  kept?: (depth: number) => Promise<ReviewedMove[] | undefined>,
  /** Where the game ratings are kept: they take a few seconds to work out. */
  ratings?: { saved(reviewed: ReviewedMove[]): Promise<Ratings | undefined>; keep(reviewed: ReviewedMove[], ratings: Ratings): void },
  /** Whose ratings the game ratings follow. */
  scale?: Scale,
  /** Opens puzzles of one kind. */
  practice?: (theme: string) => void,
  /** Saves the picture of the review. False if you cancelled. */
  savePicture?: (png: Uint8Array) => Promise<boolean>,
) {
  const depth = chosenDepth()
  root.innerHTML = `
    <div class="review">
      <div class="evalbar" data-id="evalbar" aria-hidden="true"><div data-id="fill"></div><span data-id="score"></span></div>
      <div class="column" data-id="column">
        <div class="player"><span class="avatar">B</span><span class="id"><span class="name" data-id="black-top"></span><span class="material" data-id="black-material"></span></span></div>
        <div class="board" data-id="board"></div>
        <div class="player"><span class="avatar">W</span><span class="id"><span class="name" data-id="white-bottom"></span><span class="material" data-id="white-material"></span></span></div>
        <div class="strip">
          <button data-id="prev" aria-label="Previous move">‹</button>
          <ol data-id="moves"></ol>
          <button data-id="next" aria-label="Next move">›</button>
        </div>
      </div>
      <div class="panel report">
        <p class="where" data-id="where"></p>
        <p class="status" data-id="status" role="status">Starting Stockfish…</p>
        <svg class="graph" data-id="graph" viewBox="0 0 100 100" preserveAspectRatio="none" role="img"
          aria-label="White's winning chances over the game"></svg>
        <div class="coach" data-id="coach">${bubbleHtml}</div>
        <div class="lesson" data-id="lesson" hidden>
          <button data-id="lesson-retry" class="primary">Try it again</button>
          <button data-id="lesson-show">Show me</button>
          <button data-id="lesson-puzzles">Practice</button>
        </div>
        <p data-id="find" title="An estimate from the model behind the bots, asked as players rated 1000, 1800 and 2600."></p>
        <p data-id="line"></p>
        <p data-id="opening"></p>
        <div class="steps">
          <button class="primary" data-id="key" disabled>Next key moment</button>
          <button data-id="better" disabled>Show better move</button>
          <button data-id="follow" disabled>Show follow-up</button>
          <button data-id="retry" disabled>Retry mistakes</button>
          <button data-id="answer" hidden>Show answer</button>
          <button data-id="skip" hidden>Next mistake</button>
        </div>
        <table data-id="counts"></table>
        <button data-id="toggle" aria-expanded="false">More details</button>
        <div class="details" data-id="details" hidden>
          <div data-id="lines" hidden></div>
          <table class="grades" data-id="grades"></table>
          <div class="tools">
            <button data-id="auto" disabled>Auto-play</button>
            <button data-id="flip">Flip board</button>
            <button data-id="play-from" disabled title="Play this position against the bot">Play from here</button>
            <button data-id="copy-moves">Copy moves</button>
            <button data-id="copy-position">Copy position</button>
          </div>
        </div>
        <button data-id="share" disabled>Share picture</button>
      </div>
    </div>`
  const el = (id: string) => root.querySelector<HTMLElement>(`[data-id="${id}"]`)!
  const ground = Chessground(el('board'), {
    movable: { free: false, events: { after: (from, to) => void tryMove(from, to) } },
  })
  // textContent: these names come from files.
  el('white-bottom').textContent = game.white
  el('black-top').textContent = game.black
  const portrait = faceOf(botOf(game)?.name)
  if (portrait) {
    const theirs = el(sideOf(game) === 'white' ? 'black-top' : 'white-bottom')
    theirs.textContent = titleOf(game)
    theirs.closest('.player')!.querySelector('.avatar')!.innerHTML = portrait // our own drawing
  }
  const { review, cancel } = createReview(() => depth)
  const live = createLive()
  const odds = createOdds()
  const bubble = mountBubble(el('coach'))
  const lines = mountLines(el('lines'), playLine)
  let followed = 0 // moves of the best line played out on the board
  let fen = '' // on the board now, whether from the game or tried by hand
  let trying = false
  let retry: { list: number[]; at: number; settled?: boolean } | undefined // `list` is what is left to find
  let teaching = false // the board shows the move to take away from the game
  let closed = false

  // The position after each move; `positions[0]` is the start.
  const positions = game.moves.map((m) => m.fenBefore)
  const lastMove = game.moves[game.moves.length - 1]
  if (lastMove) {
    const pos = Chess.fromSetup(parseFen(lastMove.fenBefore).unwrap()).unwrap()
    pos.play(parseUci(lastMove.uci)!)
    positions.push(makeFen(pos.toSetup()))
  }
  const square = (uci: string, at: number) => uci.slice(at, at + 2) as Key
  let results: Evidenced[] = []
  let finds: Finds = {}
  let rated: Ratings | undefined
  let accuracies = { white: '–', black: '–' }
  let current = -1 // the move on the board; -1 is the starting position
  const times = mountTimes(el('lines'), game, (index) => results.length && show(index))

  function taken(at: string) {
    const { board } = parseFen(at).unwrap()
    for (const color of ['white', 'black'] as const) el(`${color}-material`).innerHTML = takenHtml(board, color)
  }

  /** Puts a position on the board, ready for either side to be moved by hand. */
  function place(next: string, last?: string) {
    fen = next
    const pos = Chess.fromSetup(parseFen(next).unwrap()).unwrap()
    ;(el('play-from') as HTMLButtonElement).disabled = !results.length || pos.isEnd()
    ground.set({
      fen: next,
      turnColor: pos.turn,
      check: pos.isCheck(),
      lastMove: last ? [square(last, 0), square(last, 2)] : [],
      movable: { color: pos.turn, dests: chessgroundDests(pos) as Map<Key, Key[]> },
    })
    taken(next)
    showLines()
  }

  const detailed = () => !el('details').hidden
  /** Not while the player looks for a better move: the lines would tell. Out of sight, their engine rests. */
  const showLines = () => lines.show(results.length && !retry && detailed() ? fen : undefined)

  /** Puts the end of a line on the board, to look around from there. */
  function playLine(from: string, moves: string[]) {
    if (closed || retry || from !== fen) return
    aside()
    const pos = Chess.fromSetup(parseFen(from).unwrap()).unwrap()
    const sans = lineSan(from, moves, moves.length)
    for (const uci of moves.slice(0, sans.length)) pos.play(normalizeMove(pos, parseUci(uci)!))
    followed = 0
    trying = true
    el('follow').textContent = 'Show follow-up'
    playMove(sans[sans.length - 1])
    bubble.show()
    ground.setAutoShapes([])
    el('line').textContent = ''
    place(makeFen(pos.toSetup()), moves[sans.length - 1])
    el('status').textContent = `Trying ${sans.join(' ')}. Arrows go back to the game.`
    void showLine().catch(lost)
  }

  /** `cp` is from White's side. */
  function setBar(cp: number) {
    el('fill').style.height = `${winPercent(cp)}%`
    el('score').textContent = barText(cp)
  }

  const [, , , , , begun] = (game.moves[0]?.fenBefore ?? '').split(' ')
  /** "4.Nxe5", or "4…Nf6" for Black. */
  const numbered = (i: number) => {
    const half = i + (blackToMove(positions[0]) ? 1 : 0)
    return `${(Number(begun) || 1) + (half >> 1)}${half % 2 ? '…' : '.'}${game.moves[i].san}`
  }
  const blackToMove = (at: string) => at.split(' ')[1] === 'b'

  /** What the review saw in position number `i`, so the line agrees with the arrow and the grades. */
  const lookAt = async (i: number) => results[i]?.before ?? (i ? results[i - 1]?.after : undefined) ?? live.evaluate(positions[i])

  /** Shows the line Stockfish expects from here, if the board hasn't moved on. */
  async function showLine() {
    const at = fen
    const found = await (trying ? live.evaluate(at) : lookAt(better ? current : current + 1))
    if (closed || at !== fen || retry) return
    const line = lineSan(at, found.pv ?? [])
    el('line').textContent = line.length && !(lines.on && detailed()) ? `${better ? 'Better' : 'Best'} line: ${line.join(' ')}` : ''
    if (trying || better) setBar(blackToMove(at) ? -found.cp : found.cp)
    if (trying) ground.setAutoShapes(found.best ? [{ orig: square(found.best, 0), dest: square(found.best, 2), brush: 'green' }] : [])
  }

  /** The side that was you: 0 moved first. Undefined for other people's games. */
  const mySide = () => {
    const first = blackToMove(positions[0] ?? INITIAL_BOARD_FEN) ? 1 : 0
    return game.white === 'You' ? first : game.black === 'You' ? 1 - first : undefined
  }

  /** Where move `i` captured something, if it did. */
  const took = (i: number) => (game.moves[i]?.san.includes('x') ? game.moves[i].uci.slice(2, 4) : undefined)

  /** What the engine saw before and after move `i`, looking again if the review did not keep it. */
  const around = (i: number) => Promise.all([results[i].before ?? live.evaluate(positions[i]), results[i].after ?? live.evaluate(positions[i + 1])])

  async function explainMove(i: number) {
    const { cls, opening } = results[i]
    const [before, after] = await around(i)
    if (closed || trying || retry || teaching || current !== i) return
    const side = mySide()
    bubble.show(
      comment({
        fen: positions[i], uci: game.moves[i].uci, cls, opening, before, after, ply: i, last: took(i - 1),
        yours: side === undefined || i % 2 === side,
      }),
    )
  }

  /** Plays the engine's line from the move on screen, one move per press. */
  async function followUp() {
    if (retry || trying && !followed) return
    if (better) show(current)
    const i = current
    const from = positions[i + 1]
    const found = await lookAt(i + 1)
    if (closed || retry || current !== i) return
    const line = (found.pv ?? []).slice(0, 6)
    const sans = lineSan(from, line)
    if (followed >= sans.length) return void show(i) // back to the game
    const pos = Chess.fromSetup(parseFen(from).unwrap()).unwrap()
    for (const uci of line.slice(0, ++followed)) pos.play(normalizeMove(pos, parseUci(uci)!))
    trying = true
    aside()
    playMove(sans[followed - 1])
    ground.setAutoShapes([])
    place(makeFen(pos.toSetup()), line[followed - 1])
    el('line').textContent = ''
    el('status').textContent = `Follow-up: ${sans.slice(0, followed).join(' ')}`
    el('follow').textContent = followed < sans.length ? 'Next move' : 'Back to game'
    bubble.show('This is how play could go on. The arrows take you back.')
  }

  let better = false // the board shows what to play instead of the move on screen
  /** The board has left the game, so what was said about the place in it goes. */
  function aside() {
    better = false
    closeLesson()
    el('where').textContent = el('find').textContent = ''
    el('better').textContent = 'Show better move'
    ;(el('better') as HTMLButtonElement).disabled = true
  }

  /** Goes back to before the move, with the better one drawn beside it. */
  function showBetter() {
    if (better) return show(current)
    const [i, move] = [current, game.moves[current]]
    const best = results[i]?.bestUci
    if (!move || !best || retry) return
    clearTimeout(cleanup)
    better = true
    followed = 0
    place(positions[i], game.moves[i - 1]?.uci)
    ground.setAutoShapes([
      { orig: square(move.uci, 0), dest: square(move.uci, 2), brush: 'red' },
      { orig: square(best, 0), dest: square(best, 2), brush: 'green' },
    ])
    const san = lineSan(positions[i], [best])[0] ?? best
    el('where').textContent = `Before ${numbered(i)} · Green: better · Red: played`
    el('status').textContent = `${san} was better than ${move.san}`
    el('better').textContent = 'Back to the move'
    el('line').textContent = ''
    void showLine().catch(lost)
  }

  /** The next move worth stopping at, going round to the start. Without any, the first move. */
  function nextKey() {
    const keys = results.flatMap((m, i) => (KEY.includes(m.cls) ? [i] : []))
    show(keys.find((i) => teaching || i > current) ?? keys[0] ?? 0) // after the takeaway, from the start
  }

  const lost = (what: unknown) => void (closed || (el('line').textContent = String(what)))

  async function tryMove(from: Key, to: Key) {
    if (!results.length) return place(fen)
    followed = 0
    el('follow').textContent = 'Show follow-up'
    if (!retry) bubble.show()
    const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap()
    const promotes = pos.board.getRole(parseSquare(from)!) === 'pawn' && (to[1] === '1' || to[1] === '8')
    const before = fen
    const piece = promotes ? await askPromotion(pos.turn) : ''
    if (closed || fen !== before) return
    if (piece === undefined) return place(before)
    const uci = from + to + piece
    const san = makeSanAndPlay(pos, normalizeMove(pos, parseUci(uci)!))
    playMove(san)
    if (retry)
      return judgeRetry(before, uci, makeFen(pos.toSetup())).catch(() => {
        if (closed || !retry || fen !== makeFen(pos.toSetup())) return
        ask()
        el('status').textContent = 'Stockfish could not check that.'
      })
    trying = true
    aside()
    place(makeFen(pos.toSetup()), uci)
    ground.setAutoShapes([])
    el('line').textContent = ''
    el('status').textContent = `Trying ${san}. Arrows go back to the game.`
    await showLine().catch(lost)
  }

  let tries = 0 // a verdict counts only for the latest thing on screen

  function ask() {
    if (!retry) return
    aside()
    tries++
    const i = retry.list[retry.at]
    current = i - 1
    el('moves').querySelectorAll('button').forEach((b, n) => b.setAttribute('aria-current', String(n === current)))
    place(positions[i], game.moves[i - 1]?.uci)
    ground.setAutoShapes([])
    el('line').textContent = ''
    setBar(scoreAt(i - 1))
    cursor(i - 1)
    retry.settled = false
    retryButtons()
    bubble.show('Your turn to find something better.')
    el('status').textContent = `${blackToMove(positions[i]) ? 'Black' : 'White'} to move. You played ${game.moves[i].san}. Find better${retry.list.length > 1 ? ` (${retry.list.length} left)` : ''}.`
  }

  /** This mistake is dealt with: on to the next one, or done. */
  function settle(said: string) {
    if (!retry) return
    retry.settled = true
    ground.set({ movable: { dests: new Map() } })
    bubble.show(said || 'That was the one to find.')
    retryButtons()
  }

  function retryButtons() {
    const [on, settled] = [!!retry, !!retry?.settled]
    const more = on && retry!.list.length > 1
    el('answer').hidden = !on || settled
    el('skip').hidden = !more
    el('key').hidden = el('better').hidden = el('follow').hidden = on
    el('retry').textContent = !on ? 'Retry mistakes' : !settled ? 'Stop retrying' : more ? 'Stop here' : 'Finish'
    el('skip').classList.toggle('primary', settled)
    el('retry').classList.toggle('primary', settled && !more)
  }

  async function judgeRetry(before: string, uci: string, after: string) {
    const i = retry!.list[retry!.at]
    const mine = ++tries
    place(after, uci)
    ground.set({ movable: { dests: new Map() } })
    el('status').textContent = 'Checking…'
    const [look, now] = await Promise.all([live.evaluate(before), live.evaluate(after)])
    // A mate the review saw stays the goal, though a quick look may miss it.
    const was = { ...look, mate: (results[i] as Evidenced).before?.mate ?? look.mate }
    if (closed || !retry || mine !== tries) return
    if (solves(uci, game.moves[i].uci, results[i].bestUci, was, now)) {
      el('status').textContent = 'Good move!'
      return settle(praise(before, uci, now))
    }
    el('status').textContent = uci === game.moves[i].uci ? 'That is the move you played. Try again.' : 'Not quite. Try again.'
    setTimeout(() => {
      if (!closed && retry && mine === tries) place(before, game.moves[i - 1]?.uci)
    }, 900)
  }

  function setRetry(next: typeof retry) {
    tries++
    retry = next
    closeLesson()
    retryButtons()
    ;(el('follow') as HTMLButtonElement).disabled = !!retry || !results.length
    showFind() // hidden while you look for it yourself
  }

  /** The mistakes worth another go: yours, or both sides' in an imported game. */
  function mistakes() {
    const mine = mySide()
    return results.flatMap((m, i) =>
      ['mistake', 'miss', 'blunder'].includes(m.cls) && (mine === undefined || i % 2 === mine) ? [i] : [],
    )
  }

  function flip(to = !el('column').classList.contains('flipped')) {
    el('column').classList.toggle('flipped', to)
    el('evalbar').classList.toggle('flipped', to)
    ground.set({ orientation: to ? 'black' : 'white' })
  }
  flip(game.black === 'You')
  place(positions[0] ?? INITIAL_BOARD_FEN)

  let cleanup: ReturnType<typeof setTimeout> | undefined // ends the burst
  let chime: ReturnType<typeof setTimeout> | undefined // the sound that goes with it

  /** A burst of light and sparks on the square of a brilliant move, with a banner. */
  function flair(uci: string) {
    const flipped = el('column').classList.contains('flipped')
    const file = uci.charCodeAt(2) - 97
    const rank = Number(uci[3]) - 1
    const x = ((flipped ? 7 - file : file) + 0.5) * 12.5
    const y = ((flipped ? rank : 7 - rank) + 0.5) * 12.5
    const layer = document.createElement('div')
    layer.className = 'flair'
    layer.style.setProperty('--x', `${x}%`)
    layer.style.setProperty('--y', `${y}%`)
    // Sparks fly out in a ring, each a little off the even spacing.
    const sparks = Array.from({ length: 14 }, (_, n) => {
      const angle = (n / 14) * 2 * Math.PI + (n % 3) * 0.12
      const far = 70 + (n % 4) * 18
      return `<i style="--dx:${Math.round(Math.cos(angle) * far)}px;--dy:${Math.round(Math.sin(angle) * far)}px;--d:${(n % 5) * 30}ms"></i>`
    }).join('')
    // Our icon and fixed words only, so safe as HTML.
    layer.innerHTML = `<b class="ring"></b><b class="ring late"></b>${sparks}<span class="banner">${icon('brilliant')} Brilliant!</span>`
    el('board').append(layer)
    el('board').classList.add('shine')
    cleanup = setTimeout(() => {
      layer.remove()
      el('board').classList.remove('shine')
    }, 1800)
  }

  /** How many people would have found the best move here. It comes with the game ratings. */
  function showFind() {
    const chances = current >= 0 && !retry && !trying && !teaching ? finds[current] : undefined
    const san = chances && lineSan(positions[current], [results[current].bestUci])[0]
    el('find').textContent = san ? findable(san, chances) : ''
  }

  /** White's score after move `i`; -1 is the starting position. */
  function scoreAt(i: number) {
    if (i >= 0) return results[i].cpWhite
    // Before the first move White is a touch ahead (about +0.2).
    // A custom start position has the score the review gave it.
    const first = results[0]?.before?.cp ?? 0
    return game.moves[0]?.fenBefore.startsWith(INITIAL_BOARD_FEN) ? 20 : blackToMove(positions[0] ?? INITIAL_BOARD_FEN) ? -first : first
  }

  /** The line on the graph, at move `i`. */
  function cursor(i: number) {
    const at = String(i < 0 ? 0 : (i / Math.max(1, results.length - 1)) * 100)
    for (const end of ['x1', 'x2']) el('graph').querySelector('.cursor')?.setAttribute(end, at)
  }

  /** `quiet` is for getting to the takeaway: no sound, and nothing said about the move. */
  function show(i: number, quiet = false) {
    const to = Math.max(-1, Math.min(results.length - 1, i))
    clearTimeout(cleanup)
    clearTimeout(chime)
    el('board').querySelector('.flair')?.remove()
    el('board').classList.remove('shine')
    if (!quiet && to !== current && to >= 0) {
      playMove(game.moves[to].san)
      if (results[to].cls === 'brilliant') {
        chime = setTimeout(() => !closed && current === to && playSound('brilliant'), 90)
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) flair(game.moves[to].uci)
      }
    }
    current = to
    trying = better = teaching = false
    setRetry(undefined)
    const move = game.moves[current]
    const best = results[current]?.bestUci
    place(positions[current + 1], move?.uci)
    el('line').textContent = ''
    followed = 0
    el('follow').textContent = 'Show follow-up'
    if (move) bubble.show('')
    if (!quiet) void (move ? explainMove(current) : showLesson()).catch(lost)
    void showLine().catch(lost)
    // The arrow is Stockfish's choice for whoever moves next.
    const next = results[current + 1]?.bestUci
    ground.setAutoShapes([
      ...(next ? [{ orig: square(next, 0), dest: square(next, 2), brush: 'green' }] : []),
      // The grade sits on the corner of the square the piece landed on.
      ...(move
        ? [{ orig: square(move.uci, 2), customSvg: { html: `<g transform="translate(60 0) scale(0.4)">${iconShapes(labelOf(results[current].cls, move.fenBefore))}</g>` } }]
        : []),
    ])
    setBar(scoreAt(current))
    cursor(current)
    times.show(current)
    showFind()
    const over = game.result !== '*' && current === results.length - 1
    el('where').textContent = `${move ? `After ${numbered(current)}` : 'Before the first move'} · ${over ? 'End of the game' : `${blackToMove(positions[current + 1]) ? 'Black' : 'White'} to move${next ? ' · Arrow: best move' : ''}`}`
    el('better').textContent = 'Show better move'
    ;(el('better') as HTMLButtonElement).disabled = !move || !best || best === move.uci || results[current].cls === 'book'
    if (!move) el('status').textContent = 'Start. Use the arrows.'
    else {
      const { cls } = results[current]
      const hint = best && best !== move.uci && cls !== 'book' ? `. Best was ${lineSan(positions[current], [best])[0] ?? best}` : ''
      el('status').textContent = `${move.san}: ${labelOf(cls, move.fenBefore)}${hint}`
    }
    el('moves').querySelectorAll('button').forEach((b, n) => {
      b.setAttribute('aria-current', String(n === current))
      if (n === current) b.scrollIntoView({ block: 'nearest', inline: 'center' })
    })
  }

  /** The one thing to take away from the game. Undefined for other people's games, and when nothing stands out. */
  let lesson: Promise<Takeaway | undefined> | undefined
  async function findLesson() {
    const side = mySide()
    if (side === undefined) return
    const yours: Moment[] = []
    for (const [i, graded] of results.entries()) {
      if (i % 2 !== side) continue
      // Only the moves worth a word need what the engine saw.
      const [before, after] = KEY.includes(graded.cls) ? await around(i) : [{ cp: 0, best: '' }, { cp: 0, best: '' }]
      yours.push({ ply: i, name: numbered(i), fen: positions[i], uci: game.moves[i].uci, graded, before, after, last: took(i - 1) })
    }
    const beaten = outcome(game) === 'loss' && !Chess.fromSetup(parseFen(positions[results.length]).unwrap()).unwrap().isEnd()
    const end = beaten ? chance(await lookAt(results.length), results.length % 2 === side) : 0
    return takeaway(yours, { lost: beaten, timed: game.timeControl.baseMs + game.timeControl.incrementMs > 0, end })
  }

  /** Before the first move the coach says what to take away, with ways to work on it.
   *  A review opens on that move, so the board shows what the words are about. */
  async function showLesson(open = false) {
    const found = await (lesson ??= findLesson())
    if (closed || current >= 0 || trying || retry || teaching) return
    if (!found) return bubble.show(summary(results, mySide()))
    if (open && found.ply !== undefined) return teach(found)
    say(found)
    el('lesson-show').hidden = false
  }
  /** Shows the position the takeaway is about: the move played, and a better one if there was one. */
  function teach(found: Takeaway) {
    const i = found.ply!
    show(i - 1, true)
    teaching = true
    const [played, best] = [game.moves[i].uci, results[i].bestUci]
    const arrow = (uci: string, brush: string) => ({ orig: square(uci, 0), dest: square(uci, 2), brush })
    ground.setAutoShapes(!found.retry ? [arrow(played, 'green')] : [arrow(played, 'red'), ...(best ? [arrow(best, 'green')] : [])])
    el('where').textContent = `Before ${numbered(i)}${found.retry ? `${best ? ' · Green: better' : ''} · Red: played` : ' · Green: played'}`
    el('find').textContent = ''
    say(found)
    el('lesson-show').hidden = true
  }
  function say(found: Takeaway) {
    bubble.show(found.text, found.tip ?? '')
    el('status').textContent = found.retry || found.ply === undefined ? 'One thing to take away' : 'Well played'
    root.querySelector('.report')!.classList.add('opening-lesson')
    el('lesson').hidden = found.ply === undefined
    el('lesson-retry').hidden = !found.retry
    el('lesson-puzzles').hidden = !found.puzzles || !practice
    // One thing stands out: trying it again, when there is something to try.
    el('key').classList.toggle('primary', !found.retry)
  }
  function closeLesson() {
    teaching = false
    el('lesson').hidden = true
    el('key').classList.add('primary')
    root.querySelector('.report')!.classList.remove('opening-lesson')
  }

  /** Steps through the game by itself, until the end or until you do something else. */
  let auto: ReturnType<typeof setInterval> | undefined
  function stopAuto() {
    clearInterval(auto)
    auto = undefined
    el('auto').textContent = 'Auto-play'
  }
  function startAuto() {
    let at = current >= results.length - 1 ? -1 : current // from the end, start over
    const next = () => {
      if (closed) return clearInterval(auto)
      if (globalThis.speechSynthesis?.speaking) return // let the coach finish
      show(++at)
      if (at >= results.length - 1) stopAuto()
    }
    auto = setInterval(() => {
      const busy = current !== at || trying || retry || followed || document.querySelector('dialog[open]')
      if (busy) stopAuto()
      else next()
    }, 1500)
    el('auto').textContent = 'Stop'
    if (at < 0 && current >= 0) show(-1)
    else next()
  }

  const KEYS: Record<string, () => number> = {
    ArrowLeft: () => current - 1,
    ArrowRight: () => current + 1,
    ArrowUp: () => -1,
    ArrowDown: () => results.length - 1,
  }
  function onKey(event: KeyboardEvent) {
    const target = KEYS[event.key]
    if (!target || !results.length || document.querySelector('dialog[open]') || event.target instanceof HTMLInputElement || event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault() // don't scroll the page
    show(target())
  }
  document.addEventListener('keydown', onKey)

  function draw(reviewed: ReviewedMove[]) {
    results = reviewed
    lesson = undefined
    const x = (i: number) => (i / Math.max(1, reviewed.length - 1)) * 100
    const dots = reviewed.map((m, i) => `${x(i)},${100 - winPercent(m.cpWhite)}`)
    // One move is drawn as a flat line, so it can be seen.
    const points = (dots.length === 1 ? [dots[0], `100,${dots[0].split(',')[1]}`] : dots).join(' ')
    // A grade dot is a zero-length line: it stays round when the graph stretches.
    // The box is stretched to the graph's size, so a round dot needs two radii.
    const { width, height } = el('graph').getBoundingClientRect()
    const [rx, ry] = [400 / (width || 290), 400 / (height || 76)]
    const marks = reviewed
      .map((m, i) =>
        KEY.includes(m.cls)
          ? `<ellipse class="dot ${m.cls}" cx="${x(i)}" cy="${100 - winPercent(m.cpWhite)}" rx="${rx}" ry="${ry}"/>`
          : '',
      )
      .join('')
    el('graph').innerHTML =
      `<polygon points="0,100 ${points} 100,100"/><line class="middle" x1="0" y1="50" x2="100" y2="50"/>` +
      `<line class="cursor" x1="0" y1="0" x2="0" y2="100"/>${marks}`

    const white = game.moves[0]?.fenBefore.split(' ')[1] === 'b' ? 1 : 0
    const average = (parity: number) => {
      const side = reviewed.filter((_, i) => i % 2 === parity)
      return side.some((m) => m.cls !== 'book') ? gameAccuracy(side).toFixed(1) : '–'
    }
    accuracies = { white: average(white), black: average(1 - white) }
    const own = (parity: number) => reviewed.filter((m, i) => i % 2 === parity && m.cls !== 'book').length
    const rateable = Math.max(own(0), own(1)) >= MIN_MOVES
    const opening = reviewed.map((m) => m.opening).filter(Boolean).pop()
    el('opening').textContent = opening ?? ''
    const labels = reviewed.map((m, i) => labelOf(m.cls, game.moves[i].fenBefore))
    const count = (cls: Label, parity: number) => labels.filter((l, i) => l === cls && i % 2 === parity).length
    const sides = '<tr class="sides"><td>White</td><th></th><td>Black</td></tr>'
    // Our icons and fixed words only, plus notes made from numbers.
    const phaseRows = (whiteParity: number) => {
      const black = phaseGrades(reviewed, game, 'black', 1 - whiteParity)
      const cell = (g: (typeof black)[number]) =>
        `<td title="${g.note}">${g.cls ? `${icon(g.cls)}<span class="sr">${g.cls}</span>` : '–'}</td>`
      return phaseGrades(reviewed, game, 'white', whiteParity)
        .map((g, i) => `<tr>${cell(g)}<th>${g.label}</th>${cell(black[i])}</tr>`)
        .join('')
    }
    const boxes = (label: string, w: unknown, b: unknown, id = '') =>
      `<tr class="boxes"${id}><td><b>${w}</b></td><th>${label}</th><td><b>${b}</b></td></tr>`
    // Our icons, class names and numbers only, so this is safe as HTML.
    const row = (cls: Label) => {
      const cell = (parity: number) => {
        const n = count(cls, parity)
        return `<td class="${n ? cls : 'none'}">${n}</td>`
      }
      return `<tr${KEY.includes(cls as MoveClass) && labels.includes(cls) ? '' : ' class="extra"'}>${cell(white)}<th>${icon(cls)} ${cls}</th>${cell(1 - white)}</tr>`
    }
    el('counts').innerHTML =
      sides +
      (own(0) || own(1) ? boxes('Accuracy', accuracies.white, accuracies.black) : '') +
      (!rateable ? '<tr><td colspan="3" class="too-short">This game was too short to rate.</td></tr>' : boxes(`Game rating ±${scale ? 200 : 150}`, '…', '…', ` data-id="ratings" title="The rating whose players would most likely have chosen these moves, on the scale of ${scale ? 'Chess.com' : 'Lichess'}. Half come within ${scale ? 200 : 150} of the player’s real rating: people play above and below it."`)) +
      ALL.map(row).join('')
    el('grades').innerHTML = sides + phaseRows(white)
    const eventful = reviewed.some((m) => KEY.includes(m.cls))
    el('key').textContent = eventful ? 'Next key moment' : 'Start review'
    ;(el('key') as HTMLButtonElement).disabled = !reviewed.length
    detail(getPref('review-details') === 'on')
    ;(el('retry') as HTMLButtonElement).disabled = !mistakes().length
    ;(el('follow') as HTMLButtonElement).disabled = !reviewed.length
    ;(el('auto') as HTMLButtonElement).disabled = !reviewed.length

    el('moves').replaceChildren(
      ...reviewed.map((_, i) => {
        const item = document.createElement('li')
        const [number] = numbered(i).split(/(?<=[.…])/)
        if (i === 0 || number.endsWith('.')) item.append(number)
        const button = document.createElement('button')
        button.append(`${game.moves[i].san} `) // as text: SAN can come from a file
        button.insertAdjacentHTML('beforeend', icon(labels[i]))
        button.setAttribute('aria-label', `${game.moves[i].san}, ${labels[i]}`)
        button.className = labels[i]
        button.addEventListener('click', () => show(i))
        item.append(button)
        return item
      }),
    )
    root.dispatchEvent(new CustomEvent('reviewed', { detail: reviewed, bubbles: true }))
    if (reviewed.length) {
      show(-1, true)
      void showLesson(true).catch(lost)
    } else el('status').textContent = 'No moves to review'
  }

  /** Fills in the game ratings, a little after the rest. */
  async function rate(reviewed: ReviewedMove[]) {
    let found = await ratings?.saved(reviewed)
    if (!found && !closed) {
      found = gameRatings(game, reviewed, await odds.of(game, reviewed).finally(odds.close), scale)
      ratings?.keep(reviewed, found)
    }
    if (closed) return
    finds = found?.finds ?? {}
    rated = found
    showFind()
    if (!root.querySelector('[data-id="ratings"]')) return // too short to rate
    const boxes = el('ratings').querySelectorAll('b')
    for (const [i, side] of (['white', 'black'] as const).entries()) boxes[i].textContent = String(found?.[side] ?? '–')
    if (found && Object.values(found).some((r) => r === undefined))
      el('ratings').insertAdjacentHTML('afterend', `<tr><td colspan="3" class="too-short">Needs ${MIN_MOVES} moves past the opening.</td></tr>`)
  }

  el('prev').addEventListener('click', () => results.length && show(current - 1))
  el('next').addEventListener('click', () => results.length && show(current + 1))
  function detail(on: boolean) {
    el('details').hidden = !on
    el('counts').classList.toggle('all', on)
    el('toggle').textContent = on ? 'Fewer details' : 'More details'
    el('toggle').setAttribute('aria-expanded', String(on))
  }
  el('toggle').addEventListener('click', () => {
    detail(!detailed())
    setPref('review-details', detailed() ? 'on' : 'off')
    showLines()
    if (results.length) void showLine().catch(lost) // the line above goes while the engine's lines show
  })
  el('graph').addEventListener('click', (event) => {
    if (!results.length) return
    const { left, width } = el('graph').getBoundingClientRect()
    show(Math.round(((event.clientX - left) / width) * (results.length - 1)))
  })

  el('share').hidden = !savePicture
  el('share').addEventListener('click', () => {
    const labels = results.map((m, i) => labelOf(m.cls, game.moves[i].fenBefore))
    showShare({
      card: (me) => cardOf(game, labels, accuracies, rated, el('opening').textContent!, me),
      mine: !!sideOf(game),
      fen: positions[positions.length - 1],
      last: lastMove?.uci,
      turned: ground.state.orientation === 'black',
      save: savePicture!,
    })
  })
  el('flip').addEventListener('click', () => flip())
  el('auto').addEventListener('click', () => (auto ? stopAuto() : startAuto()))
  el('key').addEventListener('click', nextKey)
  el('better').addEventListener('click', showBetter)
  el('follow').addEventListener('click', () => void followUp().catch(lost))
  el('retry').addEventListener('click', () => {
    if (retry) return show(retry.settled ? retry.list[retry.at] : current)
    const list = mistakes()
    if (!list.length) return
    trying = false
    setRetry({ list, at: 0 })
    ask()
  })
  const withLesson = (id: string, act: (found: Takeaway) => void) =>
    el(id).addEventListener('click', () => void lesson?.then((found) => found && !closed && act(found)))
  withLesson('lesson-show', teach)
  withLesson('lesson-retry', ({ ply }) => {
    const list = mistakes()
    setRetry({ list, at: list.indexOf(ply!) })
    ask()
  })
  withLesson('lesson-puzzles', ({ puzzles }) => practice?.(puzzles!))
  el('skip').addEventListener('click', () => {
    if (!retry) return
    if (retry.settled) retry.list = retry.list.filter((_, n) => n !== retry!.at) // the next one takes its place
    else retry.at++
    retry.at %= retry.list.length
    ask()
  })
  el('answer').addEventListener('click', () => {
    if (!retry) return
    const i = retry.list[retry.at]
    const best = results[i].bestUci
    tries++
    place(positions[i], game.moves[i - 1]?.uci)
    ground.setAutoShapes([{ orig: square(best, 0), dest: square(best, 2), brush: 'green' }])
    el('status').textContent = `The best move was ${lineSan(positions[i], [best])[0] ?? best}.`
    settle('')
    const mine = tries
    void around(i).then(([before, after]) => closed || mine !== tries || bubble.show(explain(positions[i], game.moves[i].uci, before, after)), lost)
  })
  const copy = (what: string, text: () => string) =>
    copyText(text()).then(
      () => (el('status').textContent = `${what} copied.`),
      (error) => (el('status').textContent = String(error)),
    )
  el('copy-moves').addEventListener('click', () => copy('Moves', () => toPgn(game)))
  el('play-from').addEventListener('click', () => root.dispatchEvent(new CustomEvent('playfrom', { detail: fen, bubbles: true })))
  el('copy-position').addEventListener('click', () => copy('Position', () => fen))

  async function findReview() {
    const found = await kept?.(depth)
    if (found || closed) return { reviewed: found ?? [], fresh: false }
    const reviewed = await review(game, (done, total) => {
      if (!closed) el('status').textContent = done < total ? `Reviewing ${done} of ${total}…` : 'Looking again at the moves that matter…'
    })
    return { reviewed, fresh: true }
  }
  findReview().then(
    ({ reviewed, fresh }) => {
      if (closed) return
      draw(reviewed)
      if (fresh) onDone?.(reviewed, depth)
      rate(reviewed)
        .catch(() => closed || root.querySelectorAll('[data-id="ratings"] b').forEach((b) => (b.textContent = '–')))
        .finally(() => ((el('share') as HTMLButtonElement).disabled = !reviewed.length)) // the ratings go on the picture
    },
    (error) => void (closed || (el('status').textContent = String(error))),
  )

  return () => {
    closed = true
    clearTimeout(cleanup)
    clearTimeout(chime)
    bubble.hush()
    document.removeEventListener('keydown', onKey)
    cancel()
    live.close()
    odds.close()
    lines.close()
    ground.destroy()
  }
}
