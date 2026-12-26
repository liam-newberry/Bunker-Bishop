# Rules for agents (Claude and Codex)

Offline chess app: Tauri 2 + TypeScript. Read `PLAN.md` before any work.

- Do one task. Edit only the paths it owns. Branch and pull request named in the plan.
- `src/types.ts` is frozen. If it must change, stop and ask the owner.
- Smallest code that meets the task. No new dependencies.
- No network calls in the app, except `src/online/`: only `api.chess.com` and `lichess.org`, only when the user asks for their games; and `src/updates/`: only this project's releases on GitHub, through Tauri's updater, only when the user asks or has checking turned on. Other downloads happen only in `scripts/`.
- Don't commit model or WASM files.
- Keep credits on copied code; record it in `THIRD_PARTY_LICENSES.md`.
- Before a pull request: `npm test` and `npm run build` pass. Say what you did not check.
- Don't merge. Don't change repo visibility.
- Releases follow `RELEASING.md`. Never open, print, copy or move the update key (`~/.bunker-bishop/`), or ask for its password.
- If `cargo` is missing: `source ~/.cargo/env`.
