// Badges worked out from the saved games, so there is nothing extra to store. No DOM.
import { Chess } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { parseUci } from 'chessops/util'
import { material } from '../game/material'
import { mySide, outcome, type Summary } from '../saved'
import type { GameRecord } from '../types'

export interface Finished { game: GameRecord; summary?: Summary; brilliant: boolean }
export interface Award {
  name: string
  about: string
  icon: string // the path of a 24 x 24 line drawing
  goal: number
  have: number // never more than the goal
  date?: string // of the game that earned it
}

const botElo = (game: GameRecord) => Number(/^Bot \((\d+)\b/.exec(mySide(game) === 'white' ? game.black : game.white)?.[1] ?? 0)
const won = (f: Finished) => outcome(f.game) === 'win'
const mated = (f: Finished) => won(f) && !!f.game.moves[f.game.moves.length - 1]?.san.endsWith('#')
const myMoves = ({ game }: Finished) => game.moves.filter((m) => m.fenBefore.split(' ')[1] === mySide(game)![0])
const normalStart = (game: GameRecord) => game.moves[0]?.fenBefore.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR')

/** The most points you were behind at any time in the game. */
export function worstDeficit(game: GameRecord): number {
  const side = mySide(game)!
  // Two half-moves in a row, so being "behind" in the middle of a trade doesn't count.
  const leads = game.moves.map((m) => material(parseFen(m.fenBefore).unwrap().board, side).lead)
  return Math.max(0, ...leads.slice(1).map((lead, i) => -Math.max(lead, leads[i])))
}

const matedWithPawn = (f: Finished) => mated(f) && /^[a-h]/.test(f.game.moves[f.game.moves.length - 1].san) && !f.game.moves[f.game.moves.length - 1].san.includes('=')
const underpromoted = (f: Finished) => won(f) && myMoves(f).some((m) => /=[NBR]/.test(m.san))
const noQueen = (f: Finished) => {
  const last = f.game.moves[f.game.moves.length - 1]
  if (!won(f) || !last) return false
  const pos = Chess.fromSetup(parseFen(last.fenBefore).unwrap()).unwrap()
  pos.play(parseUci(last.uci)!)
  return pos.board.pieces(mySide(f.game)!, 'queen').isEmpty()
}

const KIND = {
  star: 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z',
  flag: 'M6 21V4h12l-3 4 3 4H6',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z',
  up: 'M4 17l5-6 4 4 7-9M15 6h5v5',
  crown: 'M4 18h16M5 15l-1-8 5 4 3-6 3 6 5-4-1 8z',
  gem: 'M7 4h10l4 5-9 11L3 9zM3 9h18',
  target: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8z',
  pawn: 'M8 20h8M9 17c1-2 2-4 2-6h2c0 2 1 4 2 6M12 5a3 3 0 100 6 3 3 0 000-6z',
}

/** All badges, given finished games against the bot, oldest first. */
export function awards(all: Finished[]): Award[] {
  const games = all.filter((f) => mySide(f.game) && botElo(f.game) && outcome(f.game) && normalStart(f.game))
  /** Reached once this many games pass the test. */
  const count = (name: string, about: string, icon: string, goal: number, test: (f: Finished) => boolean): Award => {
    const hits = games.filter(test)
    return { name, about, icon, goal, have: Math.min(goal, hits.length), date: hits[goal - 1]?.game.date }
  }
  const beat = (elo: number, name: string) => count(name, `Beat a bot rated ${elo} or higher.`, KIND.up, 1, (f) => won(f) && botElo(f.game) >= elo)
  /** The longest run of wins, and the game that first reached the goal. */
  const run = (goal: number, name: string): Award => {
    let [best, now] = [0, 0]
    let date: string | undefined
    for (const f of games) {
      now = won(f) ? now + 1 : 0
      if (now === goal) date ??= f.game.date
      best = Math.max(best, now)
    }
    return { name, about: `Win ${goal} games in a row.`, icon: KIND.flag, goal, have: Math.min(goal, best), date }
  }
  const openings = new Map<string, string>()
  for (const { game, summary } of games) {
    const name = summary?.opening?.split(/[:,]/)[0].trim()
    if (name && !openings.has(name)) openings.set(name, game.date)
  }

  return [
    count('First win', 'Win a game.', KIND.star, 1, won),
    count('Regular', 'Finish 25 games.', KIND.star, 25, () => true),
    count('Devoted', 'Finish 100 games.', KIND.star, 100, () => true),
    run(3, 'On a roll'),
    run(7, 'Unstoppable'),
    beat(1200, 'Climber'),
    beat(1600, 'Club player'),
    beat(2000, 'Expert slayer'),
    beat(2400, 'Giant killer'),
    count('Quick finish', 'Checkmate in 20 moves or fewer.', KIND.bolt, 1, (f) => mated(f) && f.game.moves.length <= 40),
    // A clock of 0 means the file has no time for that move.
    count('Under pressure', 'Win with less than 10 seconds left.', KIND.bolt, 1, (f) => won(f) && !!f.game.timeControl.baseMs && (myMoves(f).pop()?.clockMs || Infinity) < 10_000),
    count('Marathon', 'Win a game of 80 moves or more.', KIND.shield, 1, (f) => won(f) && f.game.moves.length >= 159),
    count('Comeback', 'Win after being 5 points or more behind.', KIND.shield, 1, (f) => won(f) && worstDeficit(f.game) >= 5),
    count('Humble mate', 'Give checkmate with a pawn.', KIND.pawn, 1, matedWithPawn),
    count('Not a queen', 'Promote to a rook, bishop or knight and win.', KIND.crown, 1, underpromoted),
    count('Who needs her?', 'Win without a queen on your side at the end.', KIND.crown, 1, noQueen),
    count('Brilliant!', 'Play a game with a brilliant move in it.', KIND.gem, 1, (f) => f.brilliant),
    count('Sharp', 'Win with 90% accuracy or better.', KIND.target, 1, (f) => won(f) && (f.summary?.accuracy ?? 0) >= 90),
    count('Near perfect', 'Win with 95% accuracy or better, in 20 moves or more.', KIND.target, 1, (f) => won(f) && (f.summary?.accuracy ?? 0) >= 95 && f.game.moves.length >= 39),
    { name: 'Explorer', about: 'Play 10 different openings.', icon: KIND.gem, goal: 10, have: Math.min(10, openings.size), date: [...openings.values()][9] },
  ]
}
