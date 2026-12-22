# Bunker Bishop

Offline chess.

A free, offline desktop chess app with a human-like bot. See `PLAN.md`.

It goes online only if you ask it to download your own games from Chess.com or Lichess, to review them for free.

```sh
npm install
npm run assets   # downloads the model once
npm run tauri dev
```

## Install on a Mac

```sh
CI=true npm run tauri build
```

Open the `.dmg` in `src-tauri/target/release/bundle/dmg/` and drag Bunker Bishop to Applications.
The app is not signed by Apple, so a copied app is blocked the first time:
System Settings -> Privacy & Security -> Open Anyway.

`npm test` and `npm run build` check the code. License: GPL-3.0-or-later.
