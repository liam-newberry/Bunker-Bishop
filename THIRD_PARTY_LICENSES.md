# Third-party parts

| Part | License | Source |
|---|---|---|
| Stockfish 19 (WASM build, `stockfish` npm) | GPL-3.0 | https://github.com/nmrugg/stockfish.js |
| chessground | GPL-3.0-or-later | https://github.com/lichess-org/chessground |
| chessops | GPL-3.0-or-later | https://github.com/niklasf/chessops |
| Maia-3 ONNX model and browser code | GPL-3.0 | https://github.com/CSSLab/maia-platform-frontend (commit 6f89d201) |
| Maia-3 (University of Toronto CSSLab) | AGPL-3.0 | https://github.com/CSSLab/maia3 |
| ONNX Runtime Web | MIT | https://github.com/microsoft/onnxruntime |
| Thinking-time table (`src/timing/table.json`), built from Lichess games, 2025-01 | CC0 | https://database.lichess.org |
| Opening names (`src/review/book.json`), lichess-org/chess-openings, commit 48a8c0e7 | CC0 | https://github.com/lichess-org/chess-openings |
| Puzzles (`public/puzzles.csv`, and positions in `src/lessons/lessons.ts`), chosen from the Lichess puzzle database, 2026-12-01 | CC0 | https://database.lichess.org/#puzzles |
| Chess piece pictures ("cburnett", shipped inside chessground), by Colin M.L. Burnett | GPL-2.0-or-later (also offered under BSD and GFDL) | https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces |
| Review file names (`reviewName` in `src/review/store.ts`), adapted from cyrb53 by bryc | Public domain | https://github.com/bryc/code |
| Gradle wrapper 9.9.2 (`src-tauri/gen/android/gradlew`, `gradlew.bat` and `gradle/wrapper/`), only for building the Android app | Apache-2.0 | https://github.com/gradle/gradle |
| Tauri | MIT or Apache-2.0 | https://github.com/tauri-apps/tauri |

The sounds, move-grade icons and app icon are our own (made in code).
The "Rounded" and "Sharp" pieces, the wood and marble boards, the color themes and the icon options were made for this project with Codex.

Full license texts for every package are in `public/licenses.txt`, shown on the About screen.
After changing a dependency, run `node scripts/build-licenses.mjs`.
