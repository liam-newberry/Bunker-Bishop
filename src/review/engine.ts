/** Scores are for the side to move; a forced mate is +/-MATE centipawns. */
export interface Evaluation {
  cp: number
  best: string // empty if there is no move
  second?: number // score of the second-best move, if there is one
}
export const MATE = 10_000
const DEPTH = 14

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

  transport.onLine = (line) => {
    const score = / score (cp|mate) (-?\d+)\b(?! (lower|upper)bound)/.exec(line)
    if (line.startsWith('info') && score) {
      const value = score[1] === 'cp' ? Number(score[2]) : Number(score[2]) > 0 ? MATE : -MATE
      if (/ multipv 2 /.test(line)) second = value
      else cp = value
    } else if (line.startsWith('bestmove')) {
      const best = line.split(' ')[1]
      pending?.resolve({ cp, best: best === '(none)' ? '' : best, ...(second !== undefined && { second }) })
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

  return {
    evaluate(fen: string) {
      return new Promise<Evaluation>((resolve, reject) => {
        if (failure) return reject(failure)
        pending = { resolve, reject }
        cp = 0
        second = undefined
        transport.send(`position fen ${fen}`)
        transport.send(`go depth ${depth}`)
      })
    },
    fail,
    close() {
      fail(new Error('review cancelled'))
      transport.close()
    },
  }
}

export type Engine = ReturnType<typeof createEngine>

export function createStockfish(): Engine {
  const worker = new Worker('/stockfish/stockfish-19-lite-single.js')
  const transport: Transport = {
    send: (line) => worker.postMessage(line),
    onLine: () => {},
    close: () => worker.terminate(),
  }
  const engine = createEngine(transport)
  worker.onmessage = (event) => transport.onLine(String(event.data))
  worker.onerror = (event) => engine.fail(new Error(`Stockfish stopped: ${event.message}`))
  return engine
}
