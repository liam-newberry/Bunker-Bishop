# Rules for agents (Claude and Codex)

Offline chess app: Tauri 2 + TypeScript. Read `PLAN.md` before any work.

- Do one task. Edit only the paths it owns. Branch and pull request named in the plan.
- `src/types.ts` is frozen. If it must change, stop and ask the owner.
- Smallest code that meets the task. No new dependencies.
- No network calls in the app. Downloads happen only in `scripts/`.
- Don't commit model or WASM files.
- Keep credits on copied code; record it in `THIRD_PARTY_LICENSES.md`.
- Before a pull request: `npm test` and `npm run build` pass. Say what you did not check.
- Don't merge. Don't change repo visibility.
- If `cargo` is missing: `source ~/.cargo/env`.
