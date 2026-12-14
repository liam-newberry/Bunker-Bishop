import { loadModel } from './model'

const MODEL_URL = '/maia3/maia3_simplified.onnx' // bundled with the app

let model: ReturnType<typeof loadModel> | undefined

async function load() {
  const response = await fetch(MODEL_URL)
  if (!response.ok) throw new Error('model file is missing (run: npm run assets)')
  return loadModel(await response.arrayBuffer())
}

onmessage = async ({ data }) => {
  const { id, tokens, botElo, playerElo } = data
  try {
    const run = await (model ??= load())
    // No tokens means "just load".
    postMessage({ id, logits: tokens && (await run(tokens, botElo, playerElo)) })
  } catch (error) {
    model = undefined // let the next request try loading again
    postMessage({ id, error: String(error) })
  }
}
