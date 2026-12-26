// Dev page for the board with a random-move stand-in. T5 wires the real bot.
import { chessgroundDests } from 'chessops/compat'
import { Chess } from 'chessops/chess'
import { parseFen } from 'chessops/fen'
import { parseSquare } from 'chessops/util'
import { mountGame } from './view'

mountGame(document.getElementById('app')!, {
  bot: {
    async load() {},
    async move(fen) {
      const pos = Chess.fromSetup(parseFen(fen).unwrap()).unwrap()
      const moves = [...chessgroundDests(pos)].flatMap(([from, tos]) => tos.map((to) => from + to))
      const picked = moves[Math.floor(Math.random() * moves.length)]
      const role = pos.board.getRole(parseSquare(picked.slice(0, 2))!)
      const uci = role === 'pawn' && /[18]$/.test(picked) ? `${picked}q` : picked
      return { uci, probabilities: { [uci]: 0.9, other: 0.1 }, thinkMs: 500 + Math.random() * 1500 }
    },
  },
})
