#!/bin/sh
# Puts the engine files into public/. Run once after `npm install`.
set -eu
cd "$(dirname "$0")/.."

commit=6f89d2011a4c29eb1112a9b3a1891bfc0eb91a7d
hash=47172964fecdc8ee8018e15059dc679baef550766bc7adacec227ada1288624b
model=public/maia3/maia3_simplified.onnx

mkdir -p public/maia3 public/stockfish

check() { echo "$hash  $1" | shasum -a 256 -c - >/dev/null 2>&1; }
if ! check "$model"; then
  curl -fL "https://raw.githubusercontent.com/CSSLab/maia-platform-frontend/$commit/public/maia3/maia3_simplified.onnx" -o "$model.part"
  check "$model.part" || { echo "model checksum mismatch" >&2; rm "$model.part"; exit 1; }
  mv "$model.part" "$model"
fi

cp node_modules/stockfish/bin/stockfish-19-lite-single.js node_modules/stockfish/bin/stockfish-19-lite-single.wasm public/stockfish/
