# Releasing, and the update key

The update key proves an update came from us. Its **secret half** stamps updates; its **public half** is in the app and checks the stamp. Whoever has the secret half, its password and access to our releases can put code on every user's Mac.

The app looks for `latest.json` in the newest release on GitHub. It holds the version, what's new, where the update file is, and its stamp.

## Rules

1. The secret key lives only in `~/.bunker-bishop/update.key` and one backup in a password manager. Never in this project, GitHub, a chat, or a screenshot.
2. Only the owner types the password, in their own terminal. Never on a command line, in a file, or in an environment variable.
3. Agents never open, print, copy or move the key, and never ask for the password.
4. The key is never present while the app is being built. Signing is a separate step afterwards, so no build tool sees it.
5. Every update is signed with `scripts/sign-update.mjs`. If it stops, fix the cause; never skip a check.

## Making the key (owner, once)

Choose a new, long password that is saved in the password manager.

```bash
mkdir -p -m 700 ~/.bunker-bishop && npx tauri signer generate -w ~/.bunker-bishop/update.key
```

Then save the contents of `update.key` in the same password manager entry. `update.key.pub` is the public half; it is safe to share and goes in `src-tauri/tauri.conf.json` at `plugins.updater.pubkey`.

Never run this again once an app with the public half is out: a new key cannot update old apps. Never use `--force`.

## Each release

1. Raise the version in `package.json`, `package-lock.json`, `tauri.conf.json`, `Cargo.toml` and `Cargo.lock`. It must be a higher number each time: `0.2.0` to `0.2.1` or `0.3.0`. A new `-beta` name alone is not seen as newer. Merge it to main.
2. `npm test` and `npm run build` pass.
3. Build the DMG, sign it with the Developer ID, have Apple notarize it, and staple it.
4. Write what's new in a short plain text file. People see it in the app.
5. The owner runs this in a terminal and types the password:

   ```bash
   node scripts/sign-update.mjs <path to the DMG> <path to the text file>
   ```

   It checks the key's place, permissions and password, the version, that the code is on main, Apple's signature, and that the stamp matches the public half in the app. Then it writes `latest.json`.
6. Make a **draft** release tagged `v` and the version, such as `v0.3.0`, with nothing after it. Upload the DMG, the `.app.tar.gz` and `latest.json`.
7. The owner publishes it with **Set as the latest release** on and **Set as a pre-release** off. GitHub hides pre-releases from the address the app uses, so nobody would be offered the update.
8. Open the previous version and update it from inside the app. If that fails, turn on "pre-release" for the new release: that takes the offer back. Apps that already downloaded it ask again before installing, but one that is offline then still installs it.

   Version 0.2.0 has no updater, so for the first release with one, open a test build with a lower version number and the same updater settings instead.

## If something goes wrong

- **Key or password lost:** restore the backup. With no backup, make a new key; everyone must download the next version by hand.
- **Key leaked, or maybe leaked:** treat it as leaked even if it was deleted, because git and GitHub keep old copies. Change the GitHub password and check the releases for files we did not upload. Make a new key. Sign one last update with the **old** key that carries the **new** public half, then never use the old key again. Tell users.
- **A bad update went out:** apps do not go back to an older version, so publish a fixed one with a higher number.
