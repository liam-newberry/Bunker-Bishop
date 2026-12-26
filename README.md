# Bunker Bishop

A free, offline chess app for the Mac, with a bot that plays like a person. **This is a beta.**

- Play casual games, 12 named bots, or rated games with your own Bullet, Blitz and Rapid Elo.
- Free game review: move grades, accuracy, best lines and a coach.
- Puzzles, Puzzle Rush, lessons, openings and endgame drills.
- Improve: finds what your mistakes have in common, then drills them.

Everything runs on your computer and your games stay there. It goes online only to look for updates on GitHub, which you can turn off in Settings, and if you ask it to download your own games from Chess.com or Lichess.

## Install

You need a Mac with an Apple chip (M1 or newer) and macOS 14 or later.

1. Get the `.dmg` from [Releases](https://github.com/liam-newberry/Bunker-Bishop/releases).
2. Open it and drag Bunker Bishop to Applications.

Versions after 0.2.0 update from inside the app: click **Update ready** when it appears, or turn on automatic updates in Settings. From 0.2.0 or older, do the steps above once with the newer file. Your games and progress are kept either way.

## Found a bug?

[Open an issue](https://github.com/liam-newberry/Bunker-Bishop/issues). Say what you did, what happened, and the version shown under About. Copying the moves from the review helps too.

Known limits: no Windows, Linux or Intel Mac version yet.

## Build it yourself

```sh
npm install
npm run assets   # downloads the model once (110 MB), and makes it smaller
npm run tauri dev
```

You need Node 24 or newer. `npm test` and `npm run build` check the code. `npm run tauri build` makes the installer, in `src-tauri/target/release/bundle/dmg/`. Say yes if macOS asks to control Finder, and don't set `CI`: either way the installer window loses its picture and layout. See `PLAN.md` for how it is put together.

License: GPL-3.0-or-later. Credits: `THIRD_PARTY_LICENSES.md`.
