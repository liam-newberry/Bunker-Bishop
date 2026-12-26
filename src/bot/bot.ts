import type { Bot } from '../types'
import { decode, encode, sample } from './encode'

/** The model takes about 260 MB, so it is let go after this long without a question, and loaded again for the next one. */
const IDLE_MS = 60_000

export function createBot(): Bot & { close(): void } {
  const waiting = new Map<number, { resolve: (v: Float32Array) => void; reject: (e: Error) => void }>()
  let worker: Worker | undefined
  let idle: ReturnType<typeof setTimeout> | undefined
  let nextId = 0

  function stop() {
    clearTimeout(idle)
    worker?.terminate()
    worker = undefined
  }

  function start() {
    const mine = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    mine.onmessage = ({ data }) => {
      const request = waiting.get(data.id)
      waiting.delete(data.id)
      if (data.error) request?.reject(new Error(data.error))
      else request?.resolve(data.logits)
      if (!waiting.size) idle = setTimeout(stop, IDLE_MS)
    }
    mine.onerror = (event) => {
      stop() // the next question starts a new one
      waiting.forEach((request) => request.reject(new Error(`bot stopped: ${event.message}`)))
      waiting.clear()
    }
    return mine
  }

  const ask = (message: object) =>
    new Promise<Float32Array>((resolve, reject) => {
      clearTimeout(idle)
      const id = nextId++
      waiting.set(id, { resolve, reject })
      ;(worker ??= start()).postMessage({ id, ...message })
    })

  return {
    async load() {
      await ask({})
    },
    async move(fen, botElo, playerElo) {
      const { tokens, moves } = encode(fen)
      if (!moves.length) throw new Error('no legal moves')
      const probabilities = decode(await ask({ tokens, botElo, playerElo }), moves)
      return { uci: sample(probabilities), probabilities }
    },
    close: stop,
  }
}
