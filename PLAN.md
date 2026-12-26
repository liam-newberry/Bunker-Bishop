# Bunker Bishop: build plan

A free, offline desktop chess app. You play a bot that moves and thinks like a human at a chosen rating, then review the game with Stockfish.

## 1. Decisions

| Topic | Choice | Why |
|---|---|---|
| Shell | Tauri 2 (Rust window, web UI) | The pieces we reuse are all web code. Mobile stays possible. |
| UI | TypeScript + Vite, no UI framework | A board and a few panels. |
| Board | `chessground` | Lichess's board. |
| Rules and PGN | `chessops` | Legal moves, PGN, `%clk` / `%emt` comments. |
| Bot | Maia-3 ONNX + `onnxruntime-web` | The official Maia site already runs it in a browser. |
| Rating slider | 600 to 2600, steps of 100 | The range the official site offers. These are Lichess-style ratings. |
| Review | `stockfish` (npm, WASM, single thread) | Offline, no native binary per platform. |
| Saves | PGN files | No database. |
| Server | None | |
| License | GPL-3.0 | See section 2. |

Out of scope for v1: accounts, online play, opening explorer, bot resigning or offering draws, mobile, app signing.

## 2. Licenses

| Part | License |
|---|---|
| Our code | GPL-3.0 |
| chessground, chessops, Stockfish | GPL-3.0 (or later) |
| Maia-3 code (`CSSLab/maia3`) | AGPL-3.0 |
| Maia browser code (`CSSLab/maia-platform-frontend`) | GPL-3.0 repo |

GPL-3.0 section 13 allows combining with AGPL-3.0 code. The AGPL network rule concerns users over a network; this app is offline. The Maia-3 model card says to see the code repo for the weights license, so keep both credits. The `23M-ponder` weights used since beta 3 have no card at all.

Rule: before the app is given to anyone, the repo must be public and `THIRD_PARTY_LICENSES.md` complete. This is not legal advice.

## 3. Pinned sources

| What | Commit or hash |
|---|---|
| `CSSLab/maia-platform-frontend` | `6f89d2011a4c29eb1112a9b3a1891bfc0eb91a7d` |
| `CSSLab/maia3` | `1e13597c42d4858b7cfd7cfdae01e297263364b2` |
| `UofTCSSLab/Maia3-23M-ponder` on Hugging Face, and the `public/maia3/maia3.onnx` made from it | see `scripts/fetch-assets.sh` |

Files to copy from the frontend repo (keep their credit header):

- `src/lib/engine/tensor.ts` (board to model input, output to moves)
- `src/lib/engine/data/all_moves_maia3.json`, `all_moves_maia3_reversed.json`
- `public/maia-worker.js` (read it; copy only the session and inference parts)

Model inputs: `tokens` float32 `[batch, 64, 99]` (eight positions of 12 piece kinds, then starting time, increment and time left, in hundreds of seconds), `elo_self` `[batch]`, `elo_oppo` `[batch]`. Outputs: `logits_move`, `logits_value`, `logits_time` (how long a person would think).

## 4. Layout and ownership

```
src/types.ts          shared interfaces    T0, then frozen
src/main.ts           wires modules        T0, then T5
src/game/             board, clock, loop   T1
src/bot/              Maia                 T2
src/review/           Stockfish            T3
src/pgn/              save and load        T4
scripts/              asset and data       T0, T6
src-tauri/            desktop shell        T0, T7
```

## 5. Shared interfaces (T0 writes `src/types.ts` exactly)

```ts
export interface MoveRecord {
  uci: string
  san: string
  fenBefore: string
  clockMs: number // mover's time left after the move
  elapsedMs: number // time spent on the move
}

export interface TimeControl { baseMs: number; incrementMs: number }

export interface GameRecord {
  moves: MoveRecord[]
  timeControl: TimeControl
  white: string
  black: string
  result: '1-0' | '0-1' | '1/2-1/2' | '*'
  date: string // YYYY.MM.DD
}

export interface BotMove {
  uci: string
  probabilities: Record<string, number> // all legal moves, sums to 1
}

export interface Bot {
  load(): Promise<void>
  move(fen: string, botElo: number, playerElo: number): Promise<BotMove>
}

export interface ThinkInput {
  elo: number
  timeControl: TimeControl
  clockMs: number
  ply: number
  probabilities: Record<string, number>
}
export type ThinkTime = (input: ThinkInput) => number // milliseconds

export type MoveClass =
  | 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book'
  | 'inaccuracy' | 'mistake' | 'miss' | 'blunder'

export interface ReviewedMove {
  cpWhite: number // after the move; mate = +/-10000
  bestUci: string // best move in the position before
  winDrop: number // 0..100, for the mover
  accuracy: number // 0..100
  cls: MoveClass
  opening?: string // name, when this move reaches a named opening
}

export type Review = (
  game: GameRecord,
  onProgress: (done: number, total: number) => void,
) => Promise<ReviewedMove[]>

export type ToPgn = (game: GameRecord) => string
export type FromPgn = (pgn: string) => GameRecord // throws on bad input
```

## 6. Tasks

Order: **T0, then T1 to T4 together, then T5, T6, T7.**

| Task | Agent | Reviewer | Branch | Needs |
|---|---|---|---|---|
| T0 Scaffold and engine test | Claude | Codex | `t0-scaffold` | none |
| T1 Board and game | Claude | Codex | `t1-game` | T0 |
| T2 Maia bot | Claude | Codex | `t2-bot` | T0 |
| T3 Stockfish review | Codex | Claude | `t3-review` | T0 |
| T4 PGN | Codex | Claude | `t4-pgn` | T0 |
| T5 Put it together | Claude | Codex | `t5-app` | T1 to T4 |
| T6 Human timing | Codex | Claude | `t6-timing` | T0 (merge after T5) |
| T7 Package for Mac | Claude | Codex | `t7-package` | T5, T6 |

### T0: Scaffold and engine test

- [x] Tauri 2 + Vite + TypeScript project. Test runner: `vitest`.
- [x] Install **all** dependencies now, so later tasks don't edit `package.json`: `chessground`, `chessops`, `onnxruntime-web`, `stockfish`.
- [x] `scripts/fetch-assets.sh`: download the model from the pinned commit into `public/maia3/`, check the sha256, copy the ONNX and Stockfish WASM runtime files into `public/`. Don't commit them; add to `.gitignore`.
- [x] `src/types.ts` from section 5.
- [x] `LICENSE` (GPL-3.0), `THIRD_PARTY_LICENSES.md`, `README.md`.
- [x] **Engine test, the biggest risk:** a throwaway page in the Tauri window that runs one Maia inference and one Stockfish `go depth 10`, with Wi-Fi off. Set `ort.env.wasm.numThreads = 1`. Fix the content security policy if WASM or workers are blocked.

Accept: `npm test` and `npm run tauri build` pass; both engines answer offline.
Stop: if either engine can't run in the window, stop and report. Do not start T1 to T4.

### T1: Board and game (`src/game/`)

- [x] `chessground` board, legal moves only (from `chessops`), promotion picker.
- [x] Choose color, rating (600 to 2600) and time control: 1+0, 3+2, 5+0, 10+0, 15+10.
- [x] Clocks with increment, loss on time, checkmate and draw rules, resign, new game.
- [x] Takes `Bot` and `ThinkTime` as arguments. Test with a random-move fake.
- [x] Bot waits the `ThinkTime` value, minus the time the model took.
- [x] Ignore a late bot answer after new game or resign.
- Keyboard move entry: removed at the owner's request.

Accept: tests for clock math, loss on time, threefold repetition, stale bot answer. A full game vs. the fake finishes.

### T2: Maia bot (`src/bot/`)

- [x] Run the model in a Web Worker. Use `graphOptimizationLevel: 'basic'` (the official code notes `'all'` changes the outputs).
- [x] Copy the input and output code from section 3. Handle black by mirroring, as they do.
- [x] Mask illegal moves, softmax, then **sample** from the probabilities. Always taking the top move is not human.
- [x] Drop moves under 1% probability before sampling, unless that leaves none. Put the cutoff in one constant.

Accept: tests for black mirroring, castling, promotion, en passant: only legal moves, probabilities sum to 1. From the start position at 1500, the top move is `e2e4` or `d2d4`.

### T3: Stockfish review (`src/review/`)

- [x] Run Stockfish in its own worker over UCI. Depth 14 per position, one constant.
- [x] Skip the search on a finished position (mate or stalemate); score it directly.
- [x] Use these formulas (from Lichess), no others:
  - `win% = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)`, from the mover's side
  - `winDrop = max(0, before - after)`
  - `accuracy = clamp(103.1668 * exp(-0.04354 * winDrop) - 3.1669, 0, 100)`
  - labels: see `src/review/classify.ts` (owner added brilliant, great, excellent, book, miss)
- [x] Panel: move list with marks, eval graph, accuracy per side, best-move arrow. Export a function that draws it into a given element.
- [x] Cancel cleanly when the user leaves review.

Accept: tests for the formulas, mate scores, and a known blunder (`1. f3 e5 2. g4 Qh4#`: `g4` is a blunder).

### T4: PGN (`src/pgn/`)

- [x] `toPgn` / `fromPgn` with `chessops/pgn`. Every move gets `{[%clk h:mm:ss.s] [%emt h:mm:ss.s]}`.
- [x] Headers: `Event`, `Date`, `White`, `Black`, `Result`, `TimeControl` (seconds, like `180+2`).
- [x] PGN with no clock comments still loads (times are 0).
- [x] Reject illegal moves and files over 1 MB with a clear error.

Accept: round-trip test (times within 0.1 s), a Lichess sample with `%clk`, a broken file.

### T5: Put it together (`src/main.ts`)

- [x] Connect the real bot, game, review and PGN.
- [x] Autosave every finished game to the app data folder. List, open, export. Use Tauri's file and dialog plugins, with access limited to the app folder and user-picked files.
- [x] Loading and error messages for both engines.

Accept: with Wi-Fi off, play a game, close the app, reopen it, review the game.

### T6: Human timing (`src/timing/`, `scripts/build-timing.py`)

Replaced for beta 3: the bot's model now looks at the clock and says how long a person would think, and it follows real thinking times better than this table did.

The released Maia-3 setup has time input turned off (`include_time_info: False`), so build a lookup table. No model training.

- [x] Script: stream one Lichess month ([database.lichess.org](https://database.lichess.org), free to use) and stop after 200,000 games with `%clk`. Don't download the whole month.
- [x] Time spent = previous clock - current clock + increment. Skip each side's first move.
- [x] Group by rating band (200 wide), time control, move-number band, and fraction of clock left. Store 10 quantiles per group in a JSON file under 500 KB. Groups under 100 samples fall back to a wider group.
- [x] `ThinkTime`: pick a quantile at random, shifted **shorter when one move is very likely** and longer when the choice is spread out (use the entropy of `probabilities`).
- [x] Never more than a third of the remaining clock. Premove-like speed only when the clock is nearly out.

Accept: tests that the time is never negative, never past the limit, and obvious positions average faster than unclear ones. Commit the JSON and the script.

### T7: Package for Mac

- [x] Icon and name (our own), version, unsigned `.dmg`, install notes in `README.md`.
- [x] Complete `THIRD_PARTY_LICENSES.md` and add an About screen with credits and the source link.

Accept: the `.dmg` installs and plays offline. Publishing and paid Apple signing are the owner's decisions.

## 7. How the two agents work

Each task is one branch and one pull request. Parallel tasks get their own folder:

```sh
cd "$HOME/Documents/Personal Coding/Bunker-Bishop"
git pull
git worktree add ../Bunker-Bishop-t3 -b t3-review
```

Open Claude or Codex in that folder and say:

> Read AGENTS.md and PLAN.md. Do task T3.

To review, open the **other** agent and say:

> Read AGENTS.md and PLAN.md. Review the pull request for T3.

The owner merges. Check the task's boxes in the same pull request.

## 8. Not yet checked

- That both engines run inside Tauri's window (T0 tests it).
- How true the ratings feel, mostly at 600 and 2600. Play-test after T5.
- Which Maia-3 size the ONNX file is.
