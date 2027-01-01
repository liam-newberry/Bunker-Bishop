// Coach mode during a game: comments, hints and take-backs.
import type { Api } from 'chessground/api'
import type { DrawShape } from 'chessground/draw'
import type { Key } from 'chessground/types'
import { makeFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
import { lastMoveBy, type Game } from '../game/game'
import { grade } from '../review/analyse'
import { labelOf } from '../review/classify'
import { getPref } from '../prefs'
import { youMoved } from '../saved'
import { createLive } from '../review/live'
import { iconShapes } from '../review/icons'
import { bubbleHtml, mountBubble } from './bubble'
import { position } from './facts'
import { comment, headsUp, hints } from './talk'

/** The position after a move. */
function after(fen: string, uci: string) {
  const pos = position(fen)
  pos.play(parseUci(uci)!)
  return makeFen(pos.toSetup())
}

/** A lightbulb of our own drawing. */
const BULB =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17h6M9.5 20h5M9 17c0-3-3-4-3-8a6 6 0 0112 0c0 4-3 5-3 8M10 9.5a2 2 0 012-2"/></svg>'

type Graded = ReturnType<typeof grade> & { before: Awaited<ReturnType<Live['evaluate']>>; after: Awaited<ReturnType<Live['evaluate']>> }
type Live = ReturnType<typeof createLive>

export function mountCoach(root: HTMLElement, ground: Api, takeBack: () => void, onGrade: () => void) {
  root.className = 'card coach-card'
  root.innerHTML = `${bubbleHtml}
    <div class="coach-buttons"><button data-id="hint">${BULB} Hint</button><button data-id="takeback">Take back</button></div>`
  const hintButton = root.querySelector<HTMLButtonElement>('[data-id="hint"]')!
  const back = root.querySelector<HTMLButtonElement>('[data-id="takeback"]')!
  const bubble = mountBubble(root)
  const live = createLive()

  let game: Game | undefined
  let now: string | undefined // the moves on the board ('' at the start), to drop answers that come late
  let judged = '' // the moves the verdict is about
  let verdict = ''
  let news = '' // about the bot's move
  let hint = ''
  let hintShape: DrawShape | undefined
  let step = 0
  let drawn = false // our marks are on the board
  let shown = 0 // how many moves the board shows
  let watching = true // the board shows the latest position, not an earlier one
  const pending = new Map<string, Promise<Graded>>()
  const done = new Map<string, Graded>()

  const paint = () => bubble.show(verdict, hint || news)
  /** Names a game by its moves up to and including `index`. */
  const keyOf = (index: number) => game!.record.moves.slice(0, index + 1).map((m) => m.uci).join(' ')
  const gradedAt = (index: number) => (game && index >= 0 ? done.get(keyOf(index))?.reviewed : undefined)
  const labelAt = (index: number) => {
    const graded = gradedAt(index)
    return graded && labelOf(graded.cls, game!.record.moves[index].fenBefore)
  }

  /** The hint, and the grade on the square the last shown piece landed on. */
  function drawShapes() {
    const cls = labelAt(shown - 1)
    const shapes: DrawShape[] = []
    if (cls) {
      const to = game!.record.moves[shown - 1].uci.slice(2, 4) as Key
      shapes.push({ orig: to, customSvg: { html: `<g transform="translate(60 0) scale(0.4)">${iconShapes(cls)}</g>` } })
    }
    if (hintShape && watching) shapes.push(hintShape)
    if (shapes.length || drawn) ground.setAutoShapes(shapes)
    drawn = shapes.length > 0
  }

  /** Grades a move, after the ones before it, each only once. */
  function judge(index: number): Promise<Graded> {
    const key = keyOf(index)
    let result = pending.get(key)
    if (result) return result
    const move = game!.record.moves[index]
    const next = after(move.fenBefore, move.uci)
    // A lone position doesn't know it has been seen before.
    const repeated = index === game!.record.moves.length - 1 && ['threefold repetition', 'fifty-move rule'].includes(game!.reason)
    const earlier = index ? judge(index - 1) : undefined
    result = (async () => {
      const previous = await earlier
      const before = await live.evaluate(move.fenBefore)
      const then = repeated ? { cp: 0, best: '' } : await live.evaluate(next)
      const graded = {
        ...grade({
          fen: move.fenBefore, uci: move.uci, next, before, after: then,
          inBook: previous?.inBook ?? true,
          previousDrop: previous?.reviewed.winDrop ?? 0,
          capturedOn: previous?.capturedOn,
        }),
        before,
        after: then,
      }
      done.set(key, graded)
      return graded
    })()
    pending.set(key, result)
    result.catch(() => pending.delete(key))
    return result
  }

  /** Puts a newly worked out grade on the board and in the move list. */
  const arrived = () => {
    if (!game) return
    drawShapes()
    onGrade()
  }

  async function comments(index: number, key: string) {
    const move = game!.record.moves[index]
    const { reviewed, before, after: then } = await judge(index)
    if (judged !== key) return
    const earlier = game!.record.moves[index - 1]
    verdict = comment({
      fen: move.fenBefore, uci: move.uci, cls: reviewed.cls, opening: reviewed.opening,
      before, after: then, ply: index, last: earlier?.san.includes('x') ? earlier.uci.slice(2, 4) : undefined,
    })
    paint()
  }

  const failed = () => {
    verdict = 'I can’t check moves right now.'
    paint()
  }

  function update(next: Game | undefined, onBoard = next?.record.moves.length ?? 0) {
    game = next
    shown = onBoard
    root.hidden = !game
    if (!game) {
      now = undefined
      judged = verdict = news = hint = ''
      hintShape = undefined
      step = 0
      drawShapes()
      bubble.hush()
      bubble.show()
      return
    }
    const { moves } = game.record
    watching = shown === moves.length
    const mine = game.options.playerColor[0]
    const last = moves.length - 1
    const index = lastMoveBy(moves, game.options.playerColor)
    const key = moves.map((m) => m.uci).join(' ')
    back.disabled = game.over || index < 0
    hintButton.disabled = !game.playersTurn || !watching || step > 1
    if (!watching) return drawShapes()
    if (key === now && !game.over) return drawShapes()
    now = key
    step = 0
    hint = ''
    hintShape = undefined
    hintButton.disabled = !game.playersTurn
    drawShapes()

    const theirs = last >= 0 && index !== last ? moves[last] : undefined
    news = theirs ? headsUp(theirs.fenBefore, theirs.uci, after(theirs.fenBefore, theirs.uci)) : ''
    if (game.over) {
      const won = game.record.result === (mine === 'w' ? '1-0' : '0-1')
      news = `${game.record.result === '1/2-1/2' ? 'A draw.' : won ? 'You won. Well done!' : 'I got this one.'}${youMoved(game.record) ? ' Press Review game and we’ll go over it.' : ''}`
    } else if (index < 0 && !news)
      news = getPref('played') || mine === 'b' ? 'Hi! I’ll watch your moves. Ask for a hint any time.' : 'Hi! You have the white pieces, so you go first. Click a piece to see where it can go. If you get stuck, press Hint.'

    const judgedKey = index < 0 ? '' : keyOf(index)
    if (judgedKey !== judged) {
      judged = judgedKey
      verdict = ''
      if (index >= 0) void comments(index, judgedKey).catch(failed)
    }
    // Every move gets a grade, the bot's too.
    if (last >= 0) void judge(last).then(arrived, failed)
    paint()
    // Work out the position now, so the next verdict comes quickly.
    if (game.playersTurn) void live.evaluate(makeFen(game.pos.toSetup())).catch(() => {})
  }

  hintButton.addEventListener('click', async () => {
    if (!game?.playersTurn || step > 1) return
    const key = now
    const fen = makeFen(game.pos.toSetup())
    hintButton.disabled = true
    try {
      const { best } = await live.evaluate(fen)
      if (!game || now !== key || !watching || !best) return (hintButton.disabled = false), undefined
      hint = hints(fen, best)[step]
      const from = best.slice(0, 2) as Key
      hintShape = { orig: from, ...(step && { dest: best.slice(2, 4) as Key }), brush: 'blue' }
      drawShapes()
      step++
      hintButton.disabled = step > 1
      paint()
    } catch {
      hintButton.disabled = false
      failed()
    }
  })
  back.addEventListener('click', takeBack)
  update(undefined)

  return {
    update,
    /** The grade of move number `index`, once worked out. */
    gradeOf: labelAt,
    /** White's score at the latest graded position up to `onBoard` moves. */
    score(onBoard: number) {
      for (let i = onBoard - 1; i >= 0; i--) {
        const found = gradedAt(i)
        if (found) return found.cpWhite
      }
      return 20 // White starts a touch ahead
    },
    /** Call when the game's screen closes (on) or opens (off). */
    rest: live.rest,
    close() {
      bubble.hush()
      live.close()
    },
  }
}
