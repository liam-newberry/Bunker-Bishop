import { defineConfig } from 'vite'

export default defineConfig({
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  worker: { format: 'es' },
  // Pre-bundling breaks the path ONNX Runtime uses to find its .wasm file.
  optimizeDeps: { exclude: ['onnxruntime-web'] },
})
