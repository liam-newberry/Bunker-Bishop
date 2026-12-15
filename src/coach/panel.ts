// Coach mode during a game: comments, hints and take-backs.
import type { Api } from 'chessground/api'
import type { Key } from 'chessground/types'
import { makeFen, parseFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
import { lastMoveBy, type Game } from '../game/game'
import { grade } from '../review/analyse'
import { createLive } from '../review/live'
import book from '../review/book.json'
import { bubbleHtml, mountBubble } from './bubble'
import { position } from './facts'
import { comment, headsUp, hints } from './talk'

/** The position after a move. */
function after(fen: string, uci: string) {
  const pos = position(fen)
  pos.play(parseUci(uci)!)
  return makeFen(pos.toSetup())
}
const inBook = (fen: string) => parseFen(fen).isOk && fen.split(' ').slice(0, 4).join(' ') in book

export function mountCoach(root: HTMLElement, ground: Api, takeBack: () => void) {
  root.className = 'card coach-card'
  root.innerHTML = `${bubbleHtml}
    <div class="coach-buttons"><button data-id="hint">Hint</button><button data-id="takeback">Take back</button></div>`
  const hintButton = root.querySelector<HTMLButtonElement>('[data-id="hint"]')!
  const back = root.querySelector<HTMLButtonElement>('[data-id="takeback"]')!
  const bubble = mountBubble(root)
  const live = createLive()

  let game: Game | undefined
  let now = '' // the moves on the board, to drop answers that come late
  let judged = '' // the moves the verdict is about
  let verdict = ''
  let news = '' // about the bot's move
  let hint = ''
  let step = 0
  let drawn = false // our arrows are on the board
  let watching = true // the board shows the latest position, not an earlier one

  const paint = () => bubble.show(verdict, hint || news)

  function clearShapes() {
    if (drawn) ground.setAutoShapes([])
    drawn = false
  }

  async function judge(index: number, key: string) {
    const moves = game!.record.moves.slice(0, index + 1)
    const move = moves[index]
    const fens = [...moves.map((m) => m.fenBefore), after(move.fenBefore, move.uci)]
    const previous = moves[index - 1]
    // A lone position doesn't know it has been seen before.
    const drawn = index === game!.record.moves.length - 1 && ['threefold repetition', 'fifty-move rule'].includes(game!.reason)
    const [before, then, earlier] = await Promise.all([
      live.evaluate(fens[index]),
      drawn ? { cp: 0, best: '' } : live.evaluate(fens[index + 1]),
      previous ? live.evaluate(fens[index - 1]) : undefined,
    ])
    if (judged !== key) return
    const { reviewed } = grade({
      fen: fens[index], uci: move.uci, next: fens[index + 1], before, after: then,
      inBook: fens.slice(1, index + 1).every(inBook),
      previousDrop: earlier
        ? grade({ fen: fens[index - 1], uci: previous.uci, next: fens[index], before: earlier, after: before, inBook: false, previousDrop: 0 }).reviewed.winDrop
        : 0,
      capturedOn: previous && position(fens[index]).board.occupied.size() < position(fens[index - 1]).board.occupied.size()
        ? (parseUci(previous.uci) as { to: number }).to
        : undefined,
    })
    verdict = comment({
      fen: fens[index], uci: move.uci, cls: reviewed.cls, opening: reviewed.opening,
      before, after: then, ply: index,
    })
    paint()
  }

  const failed = () => {
    verdict = 'I can’t check moves right now.'
    paint()
  }

  function update(next: Game | undefined, atEnd: boolean) {
    game = next
    watching = atEnd
    root.hidden = !game
    if (!game) {
      now = judged = verdict = news = hint = ''
      step = 0
      clearShapes()
      bubble.hush()
      bubble.show()
      return
    }
    const { moves } = game.record
    const mine = game.options.playerColor[0]
    const last = moves.length - 1
    const index = lastMoveBy(moves, game.options.playerColor)
    const key = moves.map((m) => m.uci).join(' ')
    back.disabled = game.over || index < 0
    hintButton.disabled = !game.playersTurn || !atEnd || step > 1
    if (!atEnd) return clearShapes()
    if (key === now && !game.over) return
    now = key
    step = 0
    hint = ''
    hintButton.disabled = !game.playersTurn
    clearShapes()

    const theirs = last >= 0 && index !== last ? moves[last] : undefined
    news = theirs ? headsUp(theirs.fenBefore, theirs.uci, after(theirs.fenBefore, theirs.uci)) : ''
    if (game.over) {
      const won = game.record.result === (mine === 'w' ? '1-0' : '0-1')
      news = `${game.record.result === '1/2-1/2' ? 'A draw.' : won ? 'You won. Well done!' : 'I got this one.'} Press Review game and we’ll go over it.`
    } else if (index < 0 && !news) news = 'Hi! I’ll watch your moves. Ask for a hint any time.'

    const judgedKey = index < 0 ? '' : moves.slice(0, index + 1).map((m) => m.uci).join(' ')
    if (judgedKey !== judged) {
      judged = judgedKey
      verdict = ''
      if (index >= 0) void judge(index, judgedKey).catch(failed)
    }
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
      ground.setAutoShapes([{ orig: from, ...(step && { dest: best.slice(2, 4) as Key }), brush: 'blue' }])
      drawn = true
      step++
      hintButton.disabled = step > 1
      paint()
    } catch {
      hintButton.disabled = false
      failed()
    }
  })
  back.addEventListener('click', takeBack)
  update(undefined, true)

  return {
    update,
    close() {
      bubble.hush()
      live.close()
    },
  }
}
