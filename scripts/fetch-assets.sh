#!/bin/sh
# Puts the engine files into public/. Run once after `npm install`.
set -eu
cd "$(dirname "$0")/.."

# Maia-3 by the University of Toronto CSSLab: the 23M model that also looks at the clock.
source="https://huggingface.co/UofTCSSLab/Maia3-23M-ponder/resolve/34ec2be9d651102e4ad0e9eda3d838acd69f5f9a/maia3-23m-ponder.pt"
source_hash=0ac9fb74256f9be7d74808404364b90130c4d193f999c45b01e9b5ef64281bd1
hash=8413b8efc6563d1f3b62a047fc1e4cb6b89dbfbd6fc5e7ff44d7296af376a3e0
model=public/maia3/maia3.onnx

mkdir -p public/maia3 public/stockfish

check() { echo "$2  $1" | shasum -a 256 -c - >/dev/null 2>&1; }
if ! check "$model" "$hash"; then
  # The app runs a smaller file, made here from the official one.
  weights=$(mktemp)
  trap 'rm -f "$weights" "$model.part"' EXIT
  curl -fL "$source" -o "$weights"
  check "$weights" "$source_hash" || { echo "model checksum mismatch" >&2; exit 1; }
  node scripts/build-model.mjs "$weights" "$model.part"
  check "$model.part" "$hash" || { echo "the finished model is not the expected one" >&2; exit 1; }
  mv "$model.part" "$model"
fi
rm -f public/maia3/maia3_simplified.onnx # from before December 2026

for name in stockfish-19-single stockfish-19-lite-single; do
  cp "node_modules/stockfish/bin/$name.js" "node_modules/stockfish/bin/$name.wasm" public/stockfish/
done
