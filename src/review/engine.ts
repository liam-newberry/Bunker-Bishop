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
/** An engine at work reports every few seconds. After two of these in a row without a word it is taken to be stuck. One may only mean the computer slept. */
export const SILENCE_MS = 30_000

export interface Transport {
  send(line: string): void
  onLine: (line: string) => void
  close(): void
}

/** Talks UCI to Stockfish. One evaluation at a time. */
export function createEngine(transport: Transport, depth = DEPTH) {
  type Look = Omit<Evaluation, 'best'>
  let first: Look = { cp: 0 } // the newest answer for the best move…
  let depthOf: string | undefined // …and how deep it looked
  let pair: Look | undefined // the newest where the second-best move was looked at just as deep
  let pending: { resolve: (e: Evaluation) => void; reject: (e: Error) => void } | undefined
  let failure: Error | undefined
  let turn: Promise<unknown> = Promise.resolve()
  let queued = 0 // searches asked for and not yet finished
  let watch: ReturnType<typeof setTimeout> | undefined

  /** Starts the wait for the engine's next word, or ends it if nothing is asked. */
  const listen = (again = true) => {
    clearTimeout(watch)
    if (pending) watch = setTimeout(() => {
      if (again) return listen(false)
      fail(new Error('Stockfish stopped answering. Please try again.'))
      transport.close()
    }, SILENCE_MS)
  }

  transport.onLine = (line) => {
    const score = / score (cp|mate) (-?\d+)\b(?! (lower|upper)bound)/.exec(line)
    if (line.startsWith('info') && score) {
      const value = score[1] === 'cp' ? Number(score[2]) : Number(score[2]) > 0 ? MATE : -MATE
      const depth = / depth (\d+)/.exec(line)?.[1]
      if (/ multipv 2 /.test(line)) {
        if (depth === depthOf) pair = { ...first, second: value }
      } else {
        const pv = / pv (.+)$/.exec(line)?.[1].trim().split(' ')
        first = { cp: value, ...(score[1] === 'mate' && { mate: Number(score[2]) }), ...(pv && { pv }) }
        depthOf = depth
      }
    } else if (line.startsWith('bestmove')) {
      const best = line.split(' ')[1]
      // Stopped partway, the last depth may have only one of its two scores. They are compared, so both come from the one before.
      const found = pair ?? first
      pending?.resolve({ best: found.pv?.[0] ?? (best === '(none)' ? '' : best), ...found })
      pending = undefined
    }
    listen()
  }
  transport.send('uci')
  transport.send('setoption name MultiPV value 2') // to spot the only good move

  const fail = (error: Error) => {
    failure = error
    pending?.reject(error)
    pending = undefined
    listen()
  }

  const search = (fen: string, deep = depth) =>
    new Promise<Evaluation>((resolve, reject) => {
      if (failure) return reject(failure)
      pending = { resolve, reject }
      first = { cp: 0 }
      depthOf = pair = undefined
      transport.send(`position fen ${fen}`)
      transport.send(`go depth ${deep} nodes ${MOST_NODES}`)
      listen()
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
