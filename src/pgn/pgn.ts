import { Chess, castlingSide } from 'chessops/chess'
import { makeFen, parseFen } from 'chessops/fen'
import {
  ChildNode,
  defaultGame,
  makeComment,
  makePgn,
  parseComment,
  parsePgn,
  parseVariant,
  setStartingPosition,
  startingPosition,
  type PgnNodeData,
} from 'chessops/pgn'
import { makeSanAndPlay, parseSan } from 'chessops/san'
import { kingCastlesTo, makeSquare, makeUci } from 'chessops/util'
import type { NormalMove } from 'chessops/types'
import type { FromPgn, GameRecord, MoveRecord, ToPgn } from '../types'
import { lostOnTime, markEnding, saysTimeout, termination } from './ending'

const MAX_BYTES = 1024 * 1024
const RESULTS = ['1-0', '0-1', '1/2-1/2', '*'] as const
const SAN = /^([NBRQK]?[a-h]?[1-8]?x?[a-h][1-8](=?[NBRQ])?|[O0]-[O0](-[O0])?)[+#]?[!?]*$/

/** chessops silently skips text it can't read, so look for it ourselves. */
function checkMovetext(text: string) {
  let rest = text.replace(/^﻿/, '').replace(/^\s*(\[.*\]\s*$|%.*$)/gm, '').replace(/\{[^}]*\}|;.*$/gm, ' ')
  // Drop variations, innermost first.
  for (let previous = ''; previous !== rest; ) {
    previous = rest
    rest = rest.replace(/\([^()]*\)/g, ' ')
  }
  // Only the first game is read; it ends at its result.
  for (const token of rest.replace(/\d+\.+|\$\d+/g, ' ').split(/\s+/)) {
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token)) return
    if (token && !/^[!?]+$/.test(token) && !SAN.test(token)) throw new Error(`Can't read this file at: ${token.slice(0, 20)}`)
  }
}

const tenths = (ms: number) => Math.round(ms / 100) / 10

export const toPgn: ToPgn = (game) => {
  const pgn = defaultGame<PgnNodeData>(() => new Map())
  const { baseMs, incrementMs } = game.timeControl
  pgn.headers = new Map([
    ['Event', 'Bunker Bishop game'],
    ['Date', game.date],
    ['White', game.white],
    ['Black', game.black],
    ['Result', game.result],
    ['TimeControl', baseMs || incrementMs ? `${baseMs / 1000}+${incrementMs / 1000}` : '-'],
  ])
  const onTime = lostOnTime(game)
  if (onTime !== undefined) pgn.headers.set('Termination', termination(onTime))
  if (game.moves.length) {
    const start = Chess.fromSetup(parseFen(game.moves[0].fenBefore).unwrap()).unwrap()
    setStartingPosition(pgn.headers, start) // adds FEN only if it isn't the normal start
  }
  let node = pgn.moves
  for (const move of game.moves) {
    // A game without a clock has no time left to record.
    const clock = baseMs || incrementMs ? tenths(move.clockMs) : undefined
    const comment = makeComment({ clock, emt: tenths(move.elapsedMs) })
    const child = new ChildNode<PgnNodeData>({ san: move.san, comments: [comment] })
    node.children.push(child)
    node = child
  }
  return makePgn(pgn)
}

/** Reads the first game in the text. Throws an Error with a message to show. */
export const fromPgn: FromPgn = (text) => {
  if (new TextEncoder().encode(text).length > MAX_BYTES) throw new Error('PGN file is over 1 MB')
  const [pgn] = parsePgn(text, () => new Map())
  if (!pgn) throw new Error('No chess game found in this file')
  const variant = pgn.headers.get('Variant')
  if (parseVariant(variant) !== 'chess') throw new Error(`Unsupported chess variant: ${variant}`)

  const start = startingPosition(pgn.headers)
  if (start.isErr) throw new Error('The starting position in this file is invalid')
  const pos = start.value

  checkMovetext(text)
  const moves: MoveRecord[] = []
  for (const node of pgn.moves.mainline()) {
    const move = parseSan(pos, node.san) as NormalMove | undefined
    if (!move) throw new Error(`Illegal move ${node.san} (move ${pos.fullmoves})`)
    const side = castlingSide(pos, move) // chessops: king takes rook. We store e1g1.
    const uci = side ? makeSquare(move.from) + makeSquare(kingCastlesTo(pos.turn, side)) : makeUci(move)
    const fenBefore = makeFen(pos.toSetup())
    const comments = (node.comments ?? []).map(parseComment)
    const seconds = (key: 'clock' | 'emt') => comments.find((c) => c[key] !== undefined)?.[key] ?? 0
    moves.push({
      uci,
      san: makeSanAndPlay(pos, move),
      fenBefore,
      clockMs: Math.round(seconds('clock') * 1000),
      elapsedMs: Math.round(seconds('emt') * 1000),
    })
  }
  // A game can end before the first move (resignation, time).
  if (!moves.length && !pgn.headers.has('Result')) throw new Error('No chess moves found in this file')

  const [base, increment] = (pgn.headers.get('TimeControl') ?? '').split('+').map(Number)
  const game = {
    moves,
    timeControl: { baseMs: base * 1000 || 0, incrementMs: increment * 1000 || 0 },
    white: pgn.headers.get('White') ?? '?',
    black: pgn.headers.get('Black') ?? '?',
    result: RESULTS.find((r) => r === pgn.headers.get('Result')) ?? '*',
    date: pgn.headers.get('Date') ?? '????.??.??',
  } satisfies GameRecord
  const ended = pgn.headers.get('Termination')
  if (ended) markEnding(game, saysTimeout(ended))
  return game
}
