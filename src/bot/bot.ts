import type { Bot, BotMove } from '../types'
import { decode, encode, losing, sample, thinkMs, type Clock } from './encode'
import type { Answer } from './model'

export interface HumanMove extends BotMove {
  /** How long a person would have thought about it. */
  thinkMs?: number
  /** The model's answers on how long that would be, for `thought`. */
  times?: ArrayLike<number>
  /** How likely it is to lose, from 0 to 1. */
  losing?: number
}

/** A bot that also looks at the positions that led here, oldest first, and at its clock. */
export interface HumanBot extends Bot {
  move(fen: string, botElo: number, playerElo: number, before?: string[], clock?: Clock): Promise<HumanMove>
}

/** The model takes about 80 MB, so it is let go after this long without a question, and loaded again for the next one. */
const IDLE_MS = 60_000

export function createBot(): HumanBot & { close(): void } {
  const waiting = new Map<number, { resolve: (v: Answer) => void; reject: (e: Error) => void }>()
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
      else request?.resolve(data.answer)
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
    new Promise<Answer>((resolve, reject) => {
      clearTimeout(idle)
      const id = nextId++
      waiting.set(id, { resolve, reject })
      ;(worker ??= start()).postMessage({ id, ...message })
    })

  return {
    async load() {
      await ask({})
    },
    async move(fen, botElo, playerElo, before, clock) {
      const { tokens, moves } = encode(fen, before, clock)
      if (!moves.length) throw new Error('no legal moves')
      const answer = await ask({ tokens, botElo, playerElo })
      const probabilities = decode(answer.moves, moves)
      return { uci: sample(probabilities), probabilities, thinkMs: thinkMs(answer.time), times: answer.time, losing: losing(answer.result) }
    },
    close: stop,
  }
}
