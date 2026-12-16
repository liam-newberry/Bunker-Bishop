// Plain reasons for a move, using only what was actually worked out.
import { Chess, normalizeMove } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { makeSanAndPlay } from 'chessops/san'
import { makeSquare, parseUci } from 'chessops/util'
import type { NormalMove, Square } from 'chessops/types'
import { exchange } from './classify'
import type { Evaluation } from './engine'

const position = (fen: string) => Chess.fromSetup(parseFen(fen).unwrap()).unwrap()

/** Engine moves written the normal way. Stops at the first move that doesn't fit. */
export function lineSan(fen: string, ucis: string[], limit = 6): string[] {
  const pos = position(fen)
  const out: string[] = []
  for (const uci of ucis.slice(0, limit)) {
    const parsed = parseUci(uci)
    if (!parsed || !('from' in parsed)) break
    const move = normalizeMove(pos, parsed) as NormalMove
    if (!pos.isLegal(move)) break
    out.push(makeSanAndPlay(pos, move))
  }
  return out
}

/** The piece that `uci` wins outright, if it wins at least a pawn. */
export function wins(pos: Chess, uci: string): { piece: string; square: string } | undefined {
  const move = parseUci(uci) as NormalMove | undefined
  if (!move || !('from' in move)) return
  const piece = pos.board.getRole(move.to as Square)
  if (!piece || pos.board.getColor(move.to) === pos.turn || exchange(pos, move.to) < 1) return
  return { piece, square: makeSquare(move.to) }
}

/** Why the move `played` from `fen` was worse than the engine's choice. */
export function explain(fen: string, played: string, before: Evaluation, after: Evaluation): string {
  const pos = position(fen)
  const better = lineSan(fen, [before.best])[0]
  const instead = better ? ` ${better} was stronger.` : ''
  const next = pos.clone()
  next.play(normalizeMove(next, parseUci(played)!) as NormalMove)
  // `after` is scored for the opponent.
  if (after.mate !== undefined && after.mate > 0) return `This lets the other side force mate in ${after.mate}.${instead}`
  if (before.mate !== undefined && before.mate > 0 && !(after.mate !== undefined && after.mate <= 0) && !next.isCheckmate())
    return `You had a forced mate in ${before.mate}${better ? `, starting with ${better}` : ''}.`
  const lost = after.best ? wins(next, after.best) : undefined
  if (lost) return `This lets the ${lost.piece} on ${lost.square} be taken.${instead}`
  const missed = before.best !== played ? wins(pos, before.best) : undefined
  if (missed) return `You could have won the ${missed.piece} on ${missed.square} with ${better}.`
  return better ? `${better} was stronger.` : ''
}
