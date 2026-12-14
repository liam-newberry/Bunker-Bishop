import { Chess, castlingSide, normalizeMove } from 'chessops/chess'
import { makeFen } from 'chessops/fen'
import { makeSanAndPlay } from 'chessops/san'
import { kingCastlesTo, makeSquare, makeUci, opposite, parseUci } from 'chessops/util'
import type { Color, NormalMove } from 'chessops/types'
import type { Bot, GameRecord, ThinkTime, TimeControl } from '../types'

export interface GameOptions {
  playerColor: Color
  playerElo: number
  botElo: number
  timeControl: TimeControl
}

const positionKey = (pos: Chess) => makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ')

/** One game against the bot: rules, clocks and the bot's turns. No DOM. */
export class Game {
  readonly pos = Chess.default()
  readonly record: GameRecord
  lastMove: string | undefined
  reason = ''
  private clock: Record<Color, number>
  private turnStart = Date.now()
  private seen = new Map([[positionKey(this.pos), 1]])
  private closed = false
  private botTimer: ReturnType<typeof setTimeout> | undefined
  private flagTimer: ReturnType<typeof setInterval>

  constructor(
    readonly options: GameOptions,
    private bot: Bot,
    private thinkTime: ThinkTime,
    private onChange: () => void,
    private onError: (error: unknown) => void,
  ) {
    const { timeControl, playerColor, botElo } = options
    const botName = `Bot (${botElo})`
    this.clock = { white: timeControl.baseMs, black: timeControl.baseMs }
    this.record = {
      moves: [],
      timeControl,
      white: playerColor === 'white' ? 'You' : botName,
      black: playerColor === 'black' ? 'You' : botName,
      result: '*',
      date: new Date().toLocaleDateString('sv').replaceAll('-', '.'), // local day
    }
    this.flagTimer = setInterval(() => this.checkFlag(), 100)
    void this.botTurn()
  }

  get over() {
    return this.record.result !== '*'
  }

  get playersTurn() {
    return !this.over && this.pos.turn === this.options.playerColor
  }

  timeLeft(color: Color) {
    const running = !this.over && !this.closed && this.pos.turn === color
    return Math.max(0, this.clock[color] - (running ? Date.now() - this.turnStart : 0))
  }

  /** Returns false if it isn't the player's turn or the move is illegal. */
  playerMove(uci: string): boolean {
    if (this.closed || !this.playersTurn || this.checkFlag()) return false
    if (!this.apply(uci)) return false
    void this.botTurn()
    return true
  }

  resign() {
    if (this.over || this.closed) return
    const winner = opposite(this.options.playerColor)
    this.finish(this.pos.hasInsufficientMaterial(winner) ? undefined : winner, 'resignation')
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
    if (this.over || this.closed || this.timeLeft(this.pos.turn) > 0) return this.over
    const loser = this.pos.turn
    this.clock[loser] = 0
    const winner = opposite(loser)
    this.finish(this.pos.hasInsufficientMaterial(winner) ? undefined : winner, 'time')
    return true
  }

  private finish(winner: Color | undefined, reason: string) {
    this.clock[this.pos.turn] = this.timeLeft(this.pos.turn) // keep the time already used
    this.record.result = winner === 'white' ? '1-0' : winner === 'black' ? '0-1' : '1/2-1/2'
    this.reason = reason
    clearTimeout(this.botTimer)
    clearInterval(this.flagTimer)
    this.onChange()
  }

  private async botTurn() {
    if (this.closed || this.over || this.playersTurn) return
    const { botElo, playerElo, timeControl } = this.options
    const color = this.pos.turn
    const ply = this.record.moves.length
    const stale = () => this.closed || this.over || this.record.moves.length !== ply
    try {
      const { uci, probabilities } = await this.bot.move(makeFen(this.pos.toSetup()), botElo, playerElo)
      if (stale()) return
      const clockMs = this.timeLeft(color)
      const wanted = this.thinkTime({ elo: botElo, timeControl, clockMs, ply, probabilities })
      const wait = Math.min(wanted - (Date.now() - this.turnStart), clockMs - 100)
      this.botTimer = setTimeout(() => {
        if (stale() || this.checkFlag()) return
        if (!this.apply(uci)) this.fail(new Error(`Bot chose an illegal move: ${uci}`))
      }, Math.max(0, wait))
    } catch (error) {
      if (!stale()) this.fail(error)
    }
  }
}
