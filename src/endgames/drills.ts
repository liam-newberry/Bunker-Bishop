// Endgames to play out, and when each one is over. No DOM.
// Every position was checked against the endgame tables: with best play the goal can always be reached.
import { normalizeMove, type Chess } from 'chessops/chess'
import { makeFen } from 'chessops/fen'
import { makeSanAndPlay } from 'chessops/san'
import type { Color } from 'chessops/types'
import { opposite, parseUci } from 'chessops/util'
import { position } from '../coach/facts'
import { MATE } from '../review/engine'

export type Goal = 'win' | 'draw'
/** It is your move in `fen`, so that is your side. */
export interface Drill { id: string; group: string; name: string; goal: Goal; fen: string; tip: string
  depth?: number // for the hints, where the usual search can't find the way
}

const drill = (group: string) => (id: string, name: string, goal: Goal, fen: string, tip: string, depth?: number): Drill => ({ id, group, name, goal, fen: `${fen} - - 0 1`, tip, depth })
const mates = drill('Checkmates')
const pawns = drill('Pawn endings')
const rooks = drill('Rook endings')
const others = drill('Queens and bishops')

export const DRILLS: Drill[] = [
  mates('kq-k', 'Queen', 'win', '8/8/8/4k3/8/8/8/K6Q w', "Box the king in with the queen, a knight's move away from it. Then walk your king over. Leave the king a square until you can mate."),
  mates('krr-k', 'Two rooks', 'win', '8/8/8/4k3/8/8/8/KR5R w', 'Climb like a ladder: one rook guards a row while the other checks on the next. If the king comes close, slide the rook to the far side.'),
  mates('kr-k', 'Rook', 'win', '8/8/8/4k3/8/8/8/K6R w', 'Cut the king off with the rook and bring your king up. When the kings face each other, check from the side to push it back a row.'),
  mates('kbb-k', 'Two bishops', 'win', '8/8/8/4k3/8/8/8/K1B2B2 w', 'Side by side, the bishops make a wall. Use your king to push the other king into a corner.'),
  mates('kbn-k', 'Bishop and knight', 'win', '8/8/8/4k3/8/8/8/K1B3N1 w', 'The hardest one. You can only force mate in a corner of the same color as your bishop, so drive the king there. You have 50 moves.', 20),
  pawns('kp-lead', 'Lead with your king', 'win', '4k3/8/8/4K3/8/8/4P3/8 w', 'Keep your king in front of the pawn. Face the other king with one square between you, and it has to give way.'),
  pawns('kp-hold', 'Hold against a pawn', 'draw', '8/8/4k3/8/3KP3/8/8/8 b', "Stay in front of the pawn. When you have to step back, go straight back, so you can face the king when it comes forward."),
  pawns('race', 'Race to queen', 'win', '8/8/5k2/8/P7/8/8/7K w', 'Picture a square from the pawn to the last row. If the king cannot step into it, the pawn gets through alone.'),
  pawns('triangle', 'Lose a move', 'win', '2k5/8/p1P5/P2K4/8/8/8/8 w', 'You would win if it were the other side to move. Your king has more room, so take three moves to do what could take two.'),
  pawns('outside', 'Outside passed pawn', 'win', '8/8/4k1p1/7p/P3K2P/6P1/8/8 w', 'Use the far pawn as bait. While their king goes to stop it, yours goes for the other pawns.'),
  pawns('rook-pawn', 'Hold against an edge pawn', 'draw', '8/8/3k4/8/P1K5/8/8/8 b', 'Get your king to the corner in front of the pawn. Nobody can push it out of there.'),
  pawns('reti', "Réti's trick", 'draw', '7K/8/k1P5/7p/8/8/8/8 w', 'You look too far from both pawns. Walk down the diagonal: every step comes closer to both at once.'),
  rooks('lucena', 'Build a bridge', 'win', '1K6/1P1k4/8/8/8/8/r7/2R5 w', "Your king is stuck in front of its pawn. Put the rook on the fourth row, let the king out, and use the rook to block the checks."),
  rooks('philidor', 'Hold the sixth row', 'draw', '4k3/R7/1r6/3KP3/8/8/8/8 b', 'Keep your rook on the row in front of their pawn, so the king cannot come up. When the pawn moves there, go far behind and check.'),
  rooks('vancura', 'Attack from the side', 'draw', 'R7/6k1/P4r2/8/8/2K5/8/8 b', 'Attack the edge pawn from the side, so their rook is stuck guarding it. When the king comes to help, check it away.'),
  rooks('rook-pawn-win', 'Rook against a pawn', 'win', '7R/8/8/8/2kp4/8/8/3K4 w', 'Your king is already in front of the pawn. Use the rook from behind or the side, and take the pawn together.'),
  rooks('cutoff', 'Cut the king off', 'win', '2r5/8/8/5k2/8/1K6/2P5/4R3 w', 'Your rook keeps their king off the pawn. Walk the pawn up with your king beside it, and hide from the checks.'),
  others('queen-pawn', 'Queen against a pawn', 'win', '7K/8/8/8/8/8/3pk3/Q7 w', 'Check until their king has to step in front of its own pawn. Each time it does, bring your king one step closer.'),
  others('queen-edge', 'Edge pawn against a queen', 'draw', '8/8/8/4K3/8/1Q6/p7/1k6 b', 'Go to the corner. If the queen keeps you there you have no moves, and that is stalemate.'),
  others('queen-rook', 'Queen against a rook', 'win', '8/8/8/8/3k4/3r4/8/K6Q w', 'Push the king to the edge with both pieces. Then the rook has to leave its king, and a fork wins it.'),
  others('wrong-bishop', 'The wrong bishop', 'draw', '8/8/3k4/8/7P/4KB2/8/8 b', 'Their bishop does not control the corner where the pawn queens. Get your king there and stay.'),
  others('opposite-bishops', 'Bishops of opposite colors', 'draw', '8/2b1k3/8/3PP3/3KB3/8/8/8 b', 'Two pawns down and still a draw. Make a wall on the color their bishop cannot touch, and attack a pawn to keep them tied down.'),
]

export const HOLD = 15 // moves to survive before a draw counts as held

export function play(fen: string, uci: string) {
  const pos = position(fen)
  const san = makeSanAndPlay(pos, normalizeMove(pos, parseUci(uci)!))
  return { fen: makeFen(pos.toSetup()), san }
}

/** A position for the threefold rule. */
export const spot = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

const heavy = (pos: Chess, color: Color, role: 'queen' | 'rook') => pos.board.pieces(color, role).size()
const bare = (pos: Chess, color: Color) => pos.board[color].size() === 1

// Measured against the endgame tables: in the wins, right moves scored 162 or more and spoiling ones 55 or
// less. In the draws, right moves scored -143 or more and nearly every spoiling one -260 or less.
const WINNING = 110
const HOLDING = -200

/** Whether a move gave away the goal. Both scores are Stockfish's for you, before it and after it. */
export const slipped = (goal: Goal, before: number, after: number) =>
  goal === 'win' ? before >= WINNING && after < WINNING : before > HOLDING && after <= HOLDING

export interface End { won: boolean; text: string }

/**
 * Whether the drill is over. `cp` is Stockfish's score for you with you to move, if it has been asked;
 * `seen` is how often this position has come up, and `mine` how many moves you have made.
 */
export function ended(drill: Drill, start: Chess, pos: Chess, seen: number, mine: number, cp?: number): End | undefined {
  const [me, them] = [start.turn, opposite(start.turn)]
  if (pos.isCheckmate()) return pos.turn === them ? { won: true, text: 'Checkmate!' } : { won: false, text: 'That is checkmate.' }
  const drawn = pos.isStalemate() ? 'Stalemate' : pos.isInsufficientMaterial() ? 'Not enough pieces left to win' : seen >= 3 ? 'The same position three times' : pos.halfmoves >= 100 ? 'Fifty moves without progress' : ''
  if (drawn) return { won: drill.goal === 'draw', text: `${drawn}: a draw.` }
  if (pos.turn !== me || cp === undefined) return
  if (drill.goal === 'draw') {
    const gained = (color: Color) => heavy(pos, color, 'queen') - heavy(start, color, 'queen')
    if (cp <= -MATE || (cp <= -500 && gained(them) > gained(me))) return { won: false, text: 'They break through.' }
    if (mine >= HOLD && cp > HOLDING) return { won: true, text: `You held for ${HOLD} moves. That is a draw.` }
    return
  }
  // The rest is one of the checkmates, which have drills of their own.
  const queened = heavy(pos, me, 'queen') > heavy(start, me, 'queen') && !heavy(pos, them, 'queen')
  const stripped = bare(pos, them) && !bare(start, them) && heavy(pos, me, 'queen') + heavy(pos, me, 'rook') > 0
  if ((queened || stripped) && cp >= 300) return { won: true, text: queened ? 'A new queen, and nothing can stop it.' : 'Nothing left but the king. The rest is easy.' }
}
