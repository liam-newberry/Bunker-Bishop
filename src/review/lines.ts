// Stockfish's best few lines for the position on screen, updated while it thinks.
// It has its own engine: the one that grades moves must keep its own settings.
import { MATE, type Transport } from './engine'

export interface Line {
  depth: number
  cp: number // for the side to move; a forced mate is +/-MATE
  mate?: number // moves to mate: positive if the side to move mates
  pv: string[]
}

const COUNT = 3
const LIMIT = 'depth 22 movetime 10000'

/** One line of Stockfish's thinking, or nothing if it isn't a finished score. */
export function parseInfo(text: string): { rank: number; line: Line } | undefined {
  if (!text.startsWith('info ') || /(lower|upper)bound/.test(text)) return
  const found = /\bdepth (\d+)\b.* score (cp|mate) (-?\d+)\b.* pv (.+)$/.exec(text)
  if (!found) return
  const value = Number(found[3])
  const mate = found[2] === 'mate'
  return {
    rank: Number(/ multipv (\d+)/.exec(text)?.[1] ?? 1) - 1,
    line: { depth: Number(found[1]), cp: mate ? (value > 0 ? MATE : -MATE) : value, ...(mate && { mate: value }), pv: found[4].trim().split(' ') },
  }
}

/** Follows one position at a time. Asking about another stops the search that is running. */
export function createLines(transport: Transport, onLines: (fen: string, lines: Line[]) => void) {
  let running: string | undefined // being searched
  let wanted: string | undefined // to be shown
  let stopped = false // the running search was cut short
  let lines: Line[] = []

  function start() {
    if (running || !wanted) return
    running = wanted
    lines = []
    stopped = false
    transport.send(`position fen ${running}`)
    transport.send(`go ${LIMIT}`)
  }

  transport.onLine = (text) => {
    if (text.startsWith('bestmove')) {
      const done = running
      running = undefined
      if (wanted !== done || stopped) start()
      return
    }
    if (!running || running !== wanted) return // the rest of a search nobody wants
    const info = parseInfo(text)
    if (!info || info.rank >= COUNT) return
    lines[info.rank] = info.line
    // Ranks arrive one by one; wait until none is missing.
    const known = lines.filter(Boolean)
    if (known.length === lines.length) onLines(running, known)
  }
  transport.send('uci')
  transport.send(`setoption name MultiPV value ${COUNT}`)

  return {
    /** Nothing means "stop looking". */
    show(fen?: string) {
      if (fen === wanted) return
      wanted = fen
      if (!running) return start()
      if (!stopped) transport.send('stop')
      stopped = true
    },
    close() {
      wanted = undefined
      transport.close()
    },
  }
}

/** A score from White's side, as people write it. */
export function scoreText({ cp, mate }: Line, blackToMove: boolean) {
  const sign = blackToMove ? -1 : 1
  if (mate !== undefined) return `${mate * sign < 0 ? '-' : ''}M${Math.abs(mate)}`
  const pawns = Math.round((cp * sign) / 10) / 10 || 0 // no "-0.0"
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`
}
