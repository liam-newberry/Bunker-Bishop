/** Scores are for the side to move; a forced mate is +/-MATE centipawns. */
export interface Evaluation {
  cp: number
  best: string // empty if there is no move
  second?: number // score of the second-best move, if there is one
  mate?: number // moves to mate: positive if the side to move mates
  pv?: string[] // the line the engine expects, best move first
}
export const MATE = 10_000
/** For one look at one position. */
const DEPTH = 14
/** Where a search stops short of its depth. Ordinary ones stay under 2 million, but a rare position takes 60 and holds up a review for a minute. */
const MOST_NODES = 5_000_000

export interface Transport {
  send(line: string): void
  onLine: (line: string) => void
  close(): void
}

/** Talks UCI to Stockfish. One evaluation at a time. */
export function createEngine(transport: Transport, depth = DEPTH) {
  let cp = 0
  let second: number | undefined
  let pending: { resolve: (e: Evaluation) => void; reject: (e: Error) => void } | undefined
  let failure: Error | undefined
  let mate: number | undefined
  let pv: string[] | undefined
  let turn: Promise<unknown> = Promise.resolve()
  let queued = 0 // searches asked for and not yet finished

  transport.onLine = (line) => {
    const score = / score (cp|mate) (-?\d+)\b(?! (lower|upper)bound)/.exec(line)
    if (line.startsWith('info') && score) {
      const value = score[1] === 'cp' ? Number(score[2]) : Number(score[2]) > 0 ? MATE : -MATE
      if (/ multipv 2 /.test(line)) second = value
      else {
        cp = value
        mate = score[1] === 'mate' ? Number(score[2]) : undefined
        pv = / pv (.+)$/.exec(line)?.[1].trim().split(' ')
      }
    } else if (line.startsWith('bestmove')) {
      const best = line.split(' ')[1]
      pending?.resolve({
        cp,
        best: best === '(none)' ? '' : best,
        ...(second !== undefined && { second }),
        ...(mate !== undefined && { mate }),
        ...(pv && { pv }),
      })
      pending = undefined
    }
  }
  transport.send('uci')
  transport.send('setoption name MultiPV value 2') // to spot the only good move

  const fail = (error: Error) => {
    failure = error
    pending?.reject(error)
    pending = undefined
  }

  const search = (fen: string, deep = depth) =>
    new Promise<Evaluation>((resolve, reject) => {
      if (failure) return reject(failure)
      pending = { resolve, reject }
      cp = 0
      second = mate = pv = undefined
      transport.send(`position fen ${fen}`)
      transport.send(`go depth ${deep} nodes ${MOST_NODES}`)
    })

  return {
    /** Searches run one at a time, so an answer can't be taken for another position's. */
    evaluate(fen: string, deep?: number) {
      const result = queued++ ? turn.then(() => search(fen, deep)) : search(fen, deep)
      const done = () => void queued--
      turn = result.then(done, done)
      return result
    },
    fail,
    close() {
      fail(new Error('review cancelled'))
      transport.close()
    },
  }
}

export type Engine = ReturnType<typeof createEngine>

/** Stockfish in a worker of its own. The light one is weaker, but starts at once and takes far less memory. */
export function stockfishTransport(onError: (error: Error) => void, light = false): Transport {
  const worker = new Worker(`/stockfish/stockfish-19-${light ? 'lite-' : ''}single.js`)
  const transport: Transport = {
    send: (line) => worker.postMessage(line),
    onLine: () => {},
    close: () => worker.terminate(),
  }
  worker.onmessage = (event) => transport.onLine(String(event.data))
  worker.onerror = (event) => onError(new Error(`Stockfish stopped: ${event.message}`))
  return transport
}

export function createStockfish(light = false): Engine {
  const engine: Engine = createEngine(stockfishTransport((error) => engine.fail(error), light))
  return engine
}
