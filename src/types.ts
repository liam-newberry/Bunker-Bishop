// Shared interfaces from PLAN.md section 5. Frozen: ask the owner before changing.
export interface MoveRecord {
  uci: string
  san: string
  fenBefore: string
  clockMs: number // mover's time left after the move
  elapsedMs: number // time spent on the move
}

export interface TimeControl { baseMs: number; incrementMs: number }

export interface GameRecord {
  moves: MoveRecord[]
  timeControl: TimeControl
  white: string
  black: string
  result: '1-0' | '0-1' | '1/2-1/2' | '*'
  date: string // YYYY.MM.DD
}

export interface BotMove {
  uci: string
  probabilities: Record<string, number> // all legal moves, sums to 1
}

export interface Bot {
  load(): Promise<void>
  move(fen: string, botElo: number, playerElo: number): Promise<BotMove>
}

export interface ThinkInput {
  elo: number
  timeControl: TimeControl
  clockMs: number
  ply: number
  probabilities: Record<string, number>
}
export type ThinkTime = (input: ThinkInput) => number // milliseconds

export type MoveClass =
  | 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book'
  | 'inaccuracy' | 'mistake' | 'miss' | 'blunder'

export interface ReviewedMove {
  cpWhite: number // after the move; mate = +/-10000
  bestUci: string // best move in the position before
  winDrop: number // 0..100, for the mover
  accuracy: number // 0..100
  cls: MoveClass
  opening?: string // name, when this move reaches a named opening
}

export type Review = (
  game: GameRecord,
  onProgress: (done: number, total: number) => void,
) => Promise<ReviewedMove[]>

export type ToPgn = (game: GameRecord) => string
export type FromPgn = (pgn: string) => GameRecord // throws on bad input
