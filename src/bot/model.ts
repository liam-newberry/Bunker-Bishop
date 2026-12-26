import * as ort from 'onnxruntime-web/wasm'
import { TOKENS, type Encoded } from './encode'

export interface Answer {
  moves: Float32Array
  time: Float32Array
  result: Float32Array // loss, draw, win
}

/** Loads Maia-3 and returns a function giving the logits for one position. */
export async function loadModel(bytes: ArrayBuffer | Uint8Array) {
  ort.env.wasm.numThreads = 1
  const session = await ort.InferenceSession.create(new Uint8Array(bytes), {
    graphOptimizationLevel: 'basic',
  })
  return async (tokens: Encoded['tokens'], botElo: number, playerElo: number): Promise<Answer> => {
    const out = await session.run({
      tokens: new ort.Tensor('float32', tokens, [1, 64, TOKENS]),
      elo_self: new ort.Tensor('float32', [botElo], [1]),
      elo_oppo: new ort.Tensor('float32', [playerElo], [1]),
    })
    return { moves: out.logits_move.data as Float32Array, time: out.logits_time.data as Float32Array, result: out.logits_value.data as Float32Array }
  }
}
