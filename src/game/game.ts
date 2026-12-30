import type { HumanBot } from '../bot/bot'
import { NO_CLOCK } from '../bot/encode'
import { inStyle, type Style } from '../bot/style'
import { Chess, castlingSide, normalizeMove } from 'chessops/chess'
import { makeFen, parseFen } from 'chessops/fen'
import { makeSanAndPlay } from 'chessops/san'
import { kingCastlesTo, makeSquare, makeUci, opposite, parseUci } from 'chessops/util'
import type { Color, NormalMove } from 'chessops/types'
import { characterNamed } from '../characters/characters'
import { botOf, mySide } from '../saved'
import { handSpeed, modelElo, pressureElo, resigns } from './human'
import { markTimeout } from '../pgn/ending'
import type { GameRecord, TimeControl } from '../types'

export interface GameOptions {
  startFen?: string // where to begin, if not at the usual start
  playerColor: Color
  playerElo: number
  botElo: number
  timeControl: TimeControl
  style?: Style // the bot's personality; plain human play if missing
  rated?: { name: string; rating: number } // your opponent's name, and your Elo as it starts
  character?: string // the named bot you play, if it is one
  coach?: boolean // comments, hints and take-backs; never timed
}

/** Without a clock the bot never keeps you waiting longer than this. */
const PATIENCE_MS = 2500

/** The clock is looked at many times a second, so a gap this long means the computer was asleep. */
const ASLEEP_MS = 20_000

/** Where `color` last moved, or -1. */
export function lastMoveBy(moves: GameRecord['moves'], color: Color) {
  let i = moves.length - 1
  while (i >= 0 && moves[i].fenBefore.split(' ')[1] !== color[0]) i--
  return i
}

const positionKey = (pos: Chess) => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ')

const NOTES = 20 // unfinished games to remember a clock for
type Notes = Record<string, { at: string; left: number }>
const readNotes = (text: string | undefined): Notes => {
  try {
    const notes = JSON.parse(text ?? '')
    if (notes && typeof notes === 'object') return notes
  } catch {
    // None, or damaged.
  }
  return {}
}
const whereIn = ({ moves }: GameRecord) => `${moves.length} ${moves[moves.length - 1]?.uci}`
/** The running clock of each unfinished game, by its file, noted while you think so that closing the app doesn't give
 *  the time back. Without `left`, the game is over and its note goes. */
export function noteClock(notes: string | undefined, file: string, record: GameRecord, left?: number): string {
  const { [file]: _, ...others } = readNotes(notes)
  return JSON.stringify(Object.fromEntries([...Object.entries(others), ...(left === undefined ? [] : [[file, { at: whereIn(record), left }]])].slice(-NOTES)))
}
/** What was left when this game was closed, if the note is about this very position. */
export function notedClock(notes: string | undefined, file: string, record: GameRecord): number | undefined {
  const note = readNotes(notes)[file]
  if (note?.at === whereIn(record) && Number.isFinite(note.left) && note.left >= 0) return note.left
}

/** How to carry on a saved game, or nothing if it isn't an unfinished game against the bot. */
export function resumeOptions(record: GameRecord): GameOptions | undefined {
  const playerColor = mySide(record)
  if (!playerColor || record.result !== '*' || !record.moves.length) return
  const bot = botOf(record)
  if (!bot) return
  const startFen = record.moves[0].fenBefore
  const custom = startFen !== makeFen(Chess.default().toSetup())
  const botElo = bot.elo
  const known = characterNamed(bot.name)
  return { playerColor, botElo, playerElo: botElo, timeControl: record.timeControl, ...(custom && { startFen }), ...(known && { character: known.name, style: known.style }) }
}

/** One game against the bot: rules, clocks and the bot's turns. No DOM. */
export class Game {
  pos: Chess
  readonly record: GameRecord
  lastMove: string | undefined
  reason = ''
  private clock: Record<Color, number>
  private turnStart = Date.now()
  private looked = Date.now()
  private seen: Map<string, number>
  private closed = false
  private era = 0 // goes up with each take-back
  private pausedAt: number | undefined
  private botTimer: ReturnType<typeof setTimeout> | undefined
  private flagTimer: ReturnType<typeof setInterval>

  constructor(
    readonly options: GameOptions,
    private bot: HumanBot,
    private onChange: () => void,
    private onError: (error: unknown) => void,
    /** A saved unfinished game to carry on; it keeps being written to. */
    resume?: GameRecord,
    /** What was left on the clock of the side to move when that game was closed. */
    left?: number,
  ) {
    const { timeControl, playerColor, botElo, character } = options
    this.pos = this.beginning()
    this.seen = new Map([[positionKey(this.pos), 1]])
    const botName = `Bot ${character ? `${character} ` : ''}(${botElo})`
    this.clock = { white: timeControl.baseMs, black: timeControl.baseMs }
    this.record = resume ?? {
      moves: [],
      timeControl,
      white: playerColor === 'white' ? 'You' : botName,
      black: playerColor === 'black' ? 'You' : botName,
      result: '*',
      date: new Date().toLocaleDateString('sv').replaceAll('-', '.'), // local day
    }
    if (resume) this.replay()
    // Thinking time already used still counts.
    if (left !== undefined) this.turnStart -= Math.max(0, this.clock[this.pos.turn] - left)
    this.flagTimer = setInterval(() => this.checkFlag(), 100)
    void this.botTurn()
  }

  private beginning() {
    const { startFen } = this.options
    return startFen ? Chess.fromSetup(parseFen(startFen).unwrap()).unwrap() : Chess.default()
  }

  /** Plays the saved moves again and restores both clocks. Time away doesn't count. */
  private replay() {
    for (const { uci, clockMs } of this.record.moves) {
      const move = normalizeMove(this.pos, parseUci(uci)!) as NormalMove
      if (!this.pos.isLegal(move)) throw new Error(`Saved game has an illegal move: ${uci}`)
      this.clock[this.pos.turn] = clockMs
      this.pos.play(move)
      this.lastMove = uci
      const key = positionKey(this.pos)
      this.seen.set(key, (this.seen.get(key) ?? 0) + 1)
    }
  }

  get over() {
    return this.record.result !== '*'
  }

  get playersTurn() {
    return !this.over && this.pos.turn === this.options.playerColor
  }

  timeLeft(color: Color) {
    const running = !this.over && !this.closed && this.pos.turn === color
    return Math.max(0, this.clock[color] - (running ? (this.pausedAt ?? Date.now()) - this.turnStart : 0))
  }

  get paused() {
    return this.pausedAt !== undefined
  }

  /** Stops the clock, or starts it again. Only on the player's turn, so the bot is never cut off. */
  pause(on: boolean) {
    if (this.closed || !this.playersTurn || on === this.paused || this.checkFlag()) return
    if (this.pausedAt === undefined) this.pausedAt = Date.now()
    else {
      this.turnStart += Date.now() - this.pausedAt // as if the break never happened
      this.pausedAt = undefined
    }
    this.onChange()
  }

  /** Returns false if it isn't the player's turn or the move is illegal. */
  playerMove(uci: string): boolean {
    if (this.closed || this.paused || !this.playersTurn || this.checkFlag()) return false
    if (!this.apply(uci)) return false
    void this.botTurn()
    return true
  }

  resign() {
    if (this.closed || this.checkFlag()) return // out of time already decides it
    const winner = opposite(this.options.playerColor)
    this.finish(this.pos.hasInsufficientMaterial(winner) ? undefined : winner, 'resignation')
  }

  /** Undoes the player's last move and any answer to it. Unfinished games only. */
  takeBack(): boolean {
    if (this.closed || this.over) return false
    const mine = lastMoveBy(this.record.moves, this.options.playerColor)
    if (mine < 0) return false
    clearTimeout(this.botTimer)
    this.era++ // the bot's answer to the undone move no longer counts
    this.record.moves.length = mine
    this.pos = this.beginning()
    this.seen = new Map([[positionKey(this.pos), 1]])
    this.lastMove = undefined
    this.replay()
    this.turnStart = Date.now()
    this.onChange()
    return true
  }

  /** Both sides agreed to stop here. */
  agreeDraw() {
    if (!this.closed && !this.checkFlag()) this.finish(undefined, 'agreement')
  }

  /** Stops timers; a bot answer that arrives later is ignored. */
  close() {
    this.closed = true
    clearTimeout(this.botTimer)
    clearInterval(this.flagTimer)
  }

  /** A broken bot ends the game unscored, so nobody loses on time. */
  private fail(error: unknown) {
    this.close()
    this.onError(error)
  }

  private apply(uci: string): boolean {
    const parsed = parseUci(uci)
    if (!parsed || !('from' in parsed)) return false
    const move = normalizeMove(this.pos, parsed) as NormalMove
    const lastRank = move.to >> 3 === 0 || move.to >> 3 === 7
    if (this.pos.board.getRole(move.from) === 'pawn' && lastRank && !move.promotion) return false
    if (!this.pos.isLegal(move)) return false

    const mover = this.pos.turn
    const elapsedMs = Date.now() - this.turnStart
    this.clock[mover] = Math.max(0, this.clock[mover] - elapsedMs) + this.options.timeControl.incrementMs
    const fenBefore = makeFen(this.pos.toSetup())
    // chessops writes castling as king-takes-rook; engines and PGN expect e1g1.
    const side = castlingSide(this.pos, move)
    const standard = side ? makeSquare(move.from) + makeSquare(kingCastlesTo(mover, side)) : makeUci(move)
    const san = makeSanAndPlay(this.pos, move)
    this.record.moves.push({ uci: standard, san, fenBefore, clockMs: this.clock[mover], elapsedMs })
    this.lastMove = standard
    this.turnStart = Date.now()

    const key = positionKey(this.pos)
    const count = (this.seen.get(key) ?? 0) + 1
    this.seen.set(key, count)

    const outcome = this.pos.outcome()
    if (outcome) this.finish(outcome.winner, outcome.winner ? 'checkmate' : this.pos.isStalemate() ? 'stalemate' : 'not enough pieces')
    else if (count >= 3) this.finish(undefined, 'threefold repetition')
    else if (this.pos.halfmoves >= 100) this.finish(undefined, 'fifty-move rule')
    else this.onChange()
    return true
  }

  private checkFlag(): boolean {
    const away = Date.now() - this.looked
    this.looked += away
    // Nobody loses on time while asleep, or gains any when the computer's clock is set back.
    if ((away > ASLEEP_MS || away < 0) && !this.paused) this.turnStart += away
    const untimed = !this.options.timeControl.baseMs
    if (untimed || this.over || this.closed || this.timeLeft(this.pos.turn) > 0) return this.over
    const loser = this.pos.turn
    this.clock[loser] = 0
    const winner = opposite(loser)
    this.finish(this.pos.hasInsufficientMaterial(winner) ? undefined : winner, 'time')
    return true
  }

  private finish(winner: Color | undefined, reason: string) {
    this.clock[this.pos.turn] = this.timeLeft(this.pos.turn) // keep the time already used
    this.pausedAt = undefined
    this.record.result = winner === 'white' ? '1-0' : winner === 'black' ? '0-1' : '1/2-1/2'
    this.reason = reason
    if (reason === 'time') markTimeout(this.record)
    clearTimeout(this.botTimer)
    clearInterval(this.flagTimer)
    this.onChange()
  }

  private async botTurn() {
    if (this.closed || this.over || this.playersTurn) return
    const { botElo, playerElo, timeControl } = this.options
    const color = this.pos.turn
    const ply = this.record.moves.length
    const era = this.era
    const stale = () => this.closed || this.over || this.era !== era || this.record.moves.length !== ply
    try {
      // Short of time, it plays like someone weaker.
      const elo = modelElo(pressureElo(botElo, this.timeLeft(color), timeControl))
      const fen = makeFen(this.pos.toSetup())
      const timed = !!timeControl.baseMs
      const before = this.record.moves.slice(-7).map((move) => move.fenBefore)
      const clock = timed ? { ...timeControl, leftMs: this.timeLeft(color) } : NO_CLOCK
      const { uci, probabilities, thinkMs = 0, losing = 0 } = inStyle(fen, await this.bot.move(fen, elo, playerElo, before, clock), this.options.style)
      if (stale()) return
      const clockMs = timed ? this.timeLeft(color) : clock.leftMs
      // Even a move with nothing to decide takes a moment to make, and no think takes most of the clock.
      const think = Object.keys(probabilities).length > 1 ? Math.min(thinkMs, clockMs / 3) : 0
      const wanted = Math.max(handSpeed(clockMs), think)
      // Rated opponents stand in for people. The other bots play on, so you can practice winning.
      let givesUp = !!this.options.rated && ply >= 20 && Math.random() < resigns(losing, this.timeLeft(opposite(color)))
      if (givesUp) {
        // Losing on time is no reason to resign, so ask again as if the clock were full and it were at its best.
        const calm = await this.bot.move(fen, modelElo(botElo), playerElo, before, { ...timeControl, leftMs: timeControl.baseMs })
        if (stale()) return
        givesUp = resigns(calm.losing ?? 0, 60_000) > 0
      }
      const wait = Math.min((timed ? wanted : Math.min(PATIENCE_MS, wanted)) - (Date.now() - this.turnStart), clockMs - 100)
      this.botTimer = setTimeout(() => {
        if (stale() || this.checkFlag()) return
        if (givesUp) return this.finish(opposite(color), 'resignation')
        if (!this.apply(uci)) this.fail(new Error(`Bot chose an illegal move: ${uci}`))
      }, Math.max(0, wait))
    } catch (error) {
      if (!stale()) this.fail(error)
    }
  }
}
