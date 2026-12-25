import type { Bot } from '../types'
import { decode, encode, sample } from './encode'

export function createBot(): Bot & { close(): void } {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  const waiting = new Map<number, { resolve: (v: Float32Array) => void; reject: (e: Error) => void }>()
  let nextId = 0
  let dead: Error | undefined

  worker.onmessage = ({ data }) => {
    const request = waiting.get(data.id)
    waiting.delete(data.id)
    if (data.error) request?.reject(new Error(data.error))
    else request?.resolve(data.logits)
  }
  worker.onerror = (event) => {
    dead = new Error(`bot stopped: ${event.message}`)
    waiting.forEach((request) => request.reject(dead!))
    waiting.clear()
  }

  const ask = (message: object) =>
    new Promise<Float32Array>((resolve, reject) => {
      if (dead) return reject(dead)
      const id = nextId++
      waiting.set(id, { resolve, reject })
      worker.postMessage({ id, ...message })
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
    close: () => worker.terminate(),
  }
}
