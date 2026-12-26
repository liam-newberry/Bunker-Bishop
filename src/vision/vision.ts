// Quick drills for seeing the board: what each one asks, and what is right. No DOM.
import { attacks, knightAttacks } from 'chessops/attacks'
import { makeSquare, opposite, parseSquare } from 'chessops/util'
import { position } from '../coach/facts'

export const DRILLS = {
  squares: { name: 'Squares', ask: 'Find the square', about: 'You get a name, such as f6. Tap that square.' },
  loose: { name: 'Loose pieces', ask: 'Find the loose pieces', about: 'Tap every piece, of either color, that is attacked and that nothing protects. A king is never the answer, but it can attack and protect. Ignore pins.' },
  knight: { name: 'Knight', ask: 'Jump to the marked square', about: 'Tap where the knight should go next. Always take a shortest way.' },
} as const
export type Drill = keyof typeof DRILLS

export const SECONDS = 60
export const PENALTY = 2 // seconds, for a wrong tap

const pick = <T>(all: readonly T[], random: () => number) => all[Math.floor(random() * all.length)]
const SQUARES = Array.from({ length: 64 }, (_, i) => makeSquare(i))

/** Never the same one twice running. */
export const nextSquare = (last?: string, random = Math.random) => pick(SQUARES.filter((s) => s !== last), random)

/** Pieces of either side that are attacked and not protected. */
export function loose(fen: string): string[] {
  const { board } = position(fen)
  return SQUARES.filter((name) => {
    const square = parseSquare(name)!
    const piece = board.get(square)
    if (!piece || piece.role === 'king') return false
    const reached = (color: 'white' | 'black') => [...board[color]].some((from) => attacks(board.get(from)!, from, board.occupied).has(square))
    return reached(opposite(piece.color)) && !reached(piece.color)
  })
}

/** A position with a few loose pieces, and not too many others. */
export function nextLoose(fens: string[], random = Math.random): { fen: string; answers: string[] } | undefined {
  for (let i = 0; i < 1000 && fens.length; i++) {
    const fen = pick(fens, random)
    if (fen.split(' ')[0].replace(/[^a-z]/gi, '').length > 20) continue
    const answers = loose(fen)
    if (answers.length && answers.length <= 3) return { fen, answers }
  }
}

/** Knight moves from here to there. */
export function jumps(from: string, to: string): number {
  const goal = parseSquare(to)!
  let reached = new Set([parseSquare(from)!])
  for (let n = 0; ; n++) {
    if (reached.has(goal)) return n
    reached = new Set([...reached].flatMap((s) => [...knightAttacks(s)]))
  }
}
export const isJump = (from: string, to: string) => knightAttacks(parseSquare(from)!).has(parseSquare(to)!)

/** Somewhere two to four jumps away. */
export const nextTarget = (from: string, random = Math.random) => pick(SQUARES.filter((to) => [2, 3, 4].includes(jumps(from, to))), random)
