import * as ort from 'onnxruntime-web/wasm'
import type { Encoded } from './encode'

/** Loads Maia-3 and returns a function giving the move logits for one position. */
export async function loadModel(bytes: ArrayBuffer | Uint8Array) {
  ort.env.wasm.numThreads = 1
  // 'all' changes the model's outputs (per the official Maia site).
  const session = await ort.InferenceSession.create(new Uint8Array(bytes), {
    graphOptimizationLevel: 'basic',
  })
  return async (tokens: Encoded['tokens'], botElo: number, playerElo: number) => {
    const out = await session.run({
      tokens: new ort.Tensor('float32', tokens, [1, 64, 12]),
      elo_self: new ort.Tensor('float32', [botElo], [1]),
      elo_oppo: new ort.Tensor('float32', [playerElo], [1]),
    })
    return out.logits_move.data as Float32Array
  }
}
