// The Endgames screen: pick a position and play it out against Stockfish.
import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import { chessgroundDests } from 'chessops/compat'
import { parseSquare } from 'chessops/util'
import { position } from '../coach/facts'
import '../game/game.css'
import { jsonFile } from '../jsonFile'
import { answered } from '../openings/lines'
import '../openings/openings.css'
import { today, type Progress } from '../practice/puzzles'
import '../practice/practice.css'
import '../puzzles/puzzles.css'
import { did } from '../plan/store'
import { createStockfish, type Engine, type Evaluation } from '../review/engine'
import '../review/review.css'
import { askPromotion } from '../promote'
import { playMove } from '../sound'
import { trained } from '../today/store'
import { DRILLS, ended, play, slipped, spot, type Drill } from './drills'

export const endgamesFile = jsonFile<Progress>('endgames.json', 'endgames', (saved) =>
  saved && typeof saved === 'object' && !Array.isArray(saved) && Object.values(saved).every((p: any) => Number.isInteger(p?.level) && Number.isInteger(p?.due)))

const REPLY_MS = 400 // long enough to see your own move land

/** `first` is an endgame to open right away. Call the returned function before removing it. */
export function mountEndgames(root: HTMLElement, first?: string) {
  let progress: Progress = {}
  let closed = false
  let closeDrill: (() => void) | undefined
  const isDue = (d: Drill) => progress[d.id]?.due <= today()

  function list() {
    closeDrill?.()
    closeDrill = undefined
    const due = DRILLS.filter(isDue)
    const onto = DRILLS.find((d) => !progress[d.id]) // nothing to review: the next one you haven't tried
    const card = (d: Drill) => {
      const at = progress[d.id]
      const said = !at ? 'Not tried yet' : isDue(d) ? '<b>Try it again</b>' : at.level >= 2 ? '✓ Learned' : at.level ? '✓ Done once' : 'Not yet on your own'
      return `<button class="opening-card" data-drill="${d.id}"><strong>${d.name}</strong><span>${side(d)} to move and ${d.goal}.</span><small>${said}</small><i style="--share:${Math.min(at?.level ?? 0, 2) * 50}%"></i></button>`
    }
    // Our own words and numbers only, so safe as HTML.
    root.innerHTML = `
      <div class="page openings">
        <h2>Endgames</h2>
        <p class="quiet">Play each one out against Stockfish. Do it without help on two different days and it is learned.</p>
        ${due.length ? `<button class="primary" data-id="review">Review ${due.length} endgame${due.length === 1 ? '' : 's'}</button>` : onto ? `<button class="primary" data-id="onto" data-drill="${onto.id}">${onto === DRILLS[0] ? 'Start' : 'Next'}: ${onto.name}</button>` : ''}
        ${[...new Set(DRILLS.map((d) => d.group))].map((group) => `<h3>${group}</h3><div class="grid">${DRILLS.filter((d) => d.group === group).map(card).join('')}</div>`).join('')}
      </div>`
    root.querySelector('[data-id=review]')?.addEventListener('click', () => open(due[0], true))
    for (const button of root.querySelectorAll<HTMLElement>('[data-drill]'))
      button.addEventListener('click', () => open(DRILLS.find((d) => d.id === button.dataset.drill)!))
  }

  /** `reviewing` goes on to the next one due, instead of the next in the list. */
  function open(drill: Drill, reviewing = false) {
    closeDrill?.()
    root.innerHTML = `
      <div class="review practice puzzles">
        <div class="column"><div class="board"></div></div>
        <div class="panel report">
          <button data-id="leave">‹ All endgames</button>
          <div><small>${drill.group}</small><h3>${drill.name}</h3></div>
          <p>${drill.tip}</p>
          <h3 data-id="ask">${side(drill)} to move and ${drill.goal}</h3>
          <p class="verdict" data-id="verdict" role="status"></p>
          <div class="tools">
            <button data-id="hint">Hint</button>
            <button data-id="back">Take back</button>
          </div>
          <button data-id="again">Start over</button>
          <button class="primary" data-id="next" hidden></button>
        </div>
      </div>`
    const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`[data-id="${id}"]`)!
    const [hint, back, again, next] = ['hint', 'back', 'again', 'next'].map((id) => el<HTMLButtonElement>(id))
    const start = position(drill.fen)
    let engine: Engine | undefined
    const known = new Map<string, Promise<Evaluation>>()
    let fens: string[]
    let moves: string[]
    let helped: boolean
    let over: boolean
    let run = 0 // goes up when a run or move is abandoned, so late answers are ignored
    let timer: ReturnType<typeof setTimeout> | undefined

    const ground = Chessground(root.querySelector<HTMLElement>('.board')!, {
      orientation: start.turn,
      movable: { free: false, events: { after: (from, to) => void answer(from, to) } },
    })
    /** Stockfish on the position after `upTo` moves. It is given the whole game, so it can avoid repeating itself. */
    function look(upTo = moves.length): Promise<Evaluation> {
      const game = upTo ? `${drill.fen} moves ${moves.slice(0, upTo).join(' ')}` : drill.fen
      let result = known.get(game)
      if (!result) {
        result = (engine ??= createStockfish(true)).evaluate(game, upTo % 2 ? undefined : drill.depth)
        known.set(game, result)
        result.catch(() => {
          known.delete(game)
          engine?.close() // a failed engine stays failed, so start a new one next time
          engine = undefined
        })
      }
      return result
    }
    const now = () => fens[fens.length - 1]
    const yourTurn = () => position(now()).turn === start.turn

    function verdict(text: string, tone: 'good' | 'bad' | '' = '') {
      el('verdict').textContent = text
      el('verdict').dataset.tone = tone
    }
    function keep(right: boolean) {
      progress = answered(progress, drill.id, right, today())
      endgamesFile.write(progress).catch((error) => closed || (el('ask').textContent = `Could not save: ${error}`))
    }
    /** From here on this run doesn't count as done on your own. */
    function help() {
      if (!helped && !over) keep(false)
      helped = true
    }

    function draw() {
      const pos = position(now())
      const uci = moves[moves.length - 1]
      const free = !over && pos.turn === start.turn
      ground.set({
        fen: now(), turnColor: pos.turn, check: pos.isCheck(),
        lastMove: uci ? [uci.slice(0, 2) as Key, uci.slice(2, 4) as Key] : [],
        movable: { color: free ? pos.turn : undefined, dests: free ? (chessgroundDests(pos) as Map<Key, Key[]>) : new Map() },
      })
      ground.setAutoShapes([])
      hint.disabled = !free
      back.disabled = again.disabled = !moves.length
      again.hidden = over
    }
    function push(uci: string) {
      const played = play(now(), uci)
      fens.push(played.fen)
      moves.push(uci)
      playMove(played.san)
    }
    /** Ends the run if it is over. */
    function check(cp?: number) {
      const end = ended(drill, start, position(now()), fens.filter((f) => spot(f) === spot(now())).length, Math.ceil(moves.length / 2), cp)
      if (!end) return false
      if (end.won) {
        void trained().catch(() => {})
        if (!helped) {
          keep(true)
          did({ drill: drill.id }).catch((error) => closed || (el('ask').textContent = `Could not save your plan: ${error}`))
        }
      } else help()
      over = true
      draw()
      el('ask').textContent = end.won ? (helped ? 'Done, with help' : 'Well played!') : 'Not this time'
      verdict(end.text + (end.won && helped ? ' Now try it without.' : ''), end.won ? 'good' : 'bad')
      const other = reviewing ? DRILLS.find((d) => d !== drill && isDue(d)) : DRILLS[(DRILLS.indexOf(drill) + 1) % DRILLS.length]
      const retry = !end.won || helped
      next.hidden = false
      next.textContent = retry ? 'Try it again' : other ? 'Next endgame' : 'Done'
      then = retry ? begin : other ? () => open(other, reviewing) : list
      next.focus()
      return true
    }
    let then = () => {}

    async function answer(from: Key, to: Key) {
      const pawn = position(now()).board.getRole(parseSquare(from)!) === 'pawn'
      const before = run
      const piece = pawn && (to[1] === '1' || to[1] === '8') ? await askPromotion(position(now()).turn) : ''
      if (closed || before !== run) return
      if (piece === undefined) return draw()
      push(from + to + piece)
      const mine = ++run
      verdict('')
      draw()
      if (check()) return
      const stale = () => closed || mine !== run
      try {
        const asked = Date.now()
        // The first is usually known already: it was looked at while you were thinking.
        const [was, is] = [await look(moves.length - 1), await look()]
        if (stale()) return
        if (slipped(drill.goal, was.cp, -is.cp)) verdict(drill.goal === 'win' ? 'That lets the win slip. Take it back, or play on.' : 'That loses the draw. Take it back, or play on.', 'bad')
        timer = setTimeout(async () => {
          push(is.best)
          draw()
          if (check()) return
          const { cp } = await look().catch(() => ({ cp: undefined }))
          if (!stale()) check(cp)
        }, Math.max(0, REPLY_MS - (Date.now() - asked)))
      } catch (error) {
        if (!stale()) verdict(`Stockfish stopped: ${error instanceof Error ? error.message : error}`, 'bad')
      }
    }

    function begin() {
      run++
      clearTimeout(timer)
      fens = [drill.fen]
      moves = []
      helped = over = false
      next.hidden = true
      el('ask').textContent = `${side(drill)} to move and ${drill.goal}`
      verdict('')
      draw()
      void look().catch(() => {}) // reported when you move
    }

    hint.addEventListener('click', async () => {
      const mine = run
      hint.disabled = true
      help()
      const found = await look().catch(() => undefined)
      if (closed || mine !== run || !found?.best || !yourTurn()) return
      ground.setAutoShapes([{ orig: found.best.slice(0, 2) as Key, dest: found.best.slice(2, 4) as Key, brush: 'green' }])
    })
    back.addEventListener('click', () => {
      run++
      clearTimeout(timer)
      help()
      over = false
      const undo = yourTurn() ? 2 : 1
      fens.length -= undo
      moves.length -= undo
      next.hidden = true
      el('ask').textContent = `${side(drill)} to move and ${drill.goal}`
      verdict('')
      draw()
    })
    again.addEventListener('click', begin)
    next.addEventListener('click', () => then())
    el('leave').addEventListener('click', list)
    closeDrill = () => {
      run++
      clearTimeout(timer)
      engine?.close()
      ground.destroy()
    }
    begin()
  }

  root.innerHTML = '<p>Loading…</p>'
  endgamesFile.read().then(
    (saved) => {
      if (closed) return
      progress = saved ?? {}
      const wanted = DRILLS.find((d) => d.id === first)
      if (wanted) open(wanted)
      else list()
    },
    (error) => closed || (root.firstElementChild!.textContent = `Could not open your endgames: ${error instanceof Error ? error.message : error}`),
  )
  return () => {
    closed = true
    closeDrill?.()
  }
}

const side = (d: Drill) => (d.fen.split(' ')[1] === 'w' ? 'White' : 'Black')
