// Saved games: PGN files in the app's own data folder, plus files the user picks.
import { open, save } from '@tauri-apps/plugin-dialog'
import { BaseDirectory, exists, mkdir, readDir, readTextFile, stat, writeTextFile } from '@tauri-apps/plugin-fs'
import { fromPgn, toPgn } from './pgn/pgn'
import type { GameRecord } from './types'

const DIR = 'games'
const inAppData = { baseDir: BaseDirectory.AppData }
const PGN = [{ name: 'Chess game', extensions: ['pgn'] }]

export async function saveGame(game: GameRecord) {
  await mkdir(DIR, { ...inAppData, recursive: true })
  // Sorts by time, and is a legal file name everywhere.
  const name = `${new Date().toISOString().replace(/[:.]/g, '-')}.pgn`
  await writeTextFile(`${DIR}/${name}`, toPgn(game), inAppData)
}

/** Newest first. A file that can't be read is listed with its error. */
export async function listGames() {
  if (!(await exists(DIR, inAppData))) return []
  const names = (await readDir(DIR, inAppData)).map((e) => e.name).filter((n) => n.endsWith('.pgn'))
  return Promise.all(
    names.sort().reverse().map(async (name) => {
      try {
        return { name, game: fromPgn(await readTextFile(`${DIR}/${name}`, inAppData)) }
      } catch (error) {
        return { name, error: String(error) }
      }
    }),
  )
}

/** Returns nothing if the user cancels the file picker. */
export async function openGame() {
  const path = await open({ filters: PGN, multiple: false, directory: false })
  if (!path) return
  // Check the size before reading, so a huge file can't freeze the app.
  if ((await stat(path)).size > 1024 * 1024) throw new Error('PGN file is over 1 MB')
  return fromPgn(await readTextFile(path))
}

export async function exportGame(game: GameRecord) {
  const path = await save({ filters: PGN, defaultPath: `chess-bot-${game.date}.pgn` })
  if (path) await writeTextFile(path, toPgn(game))
}
