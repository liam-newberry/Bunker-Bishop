// What was worked out about each game, in one file, so no game is studied twice.
import { BaseDirectory, exists, mkdir, readTextFile, rename, writeTextFile } from '@tauri-apps/plugin-fs'
import type { Studied } from './lessons'

const FILE = 'improve/games.json'
const at = { baseDir: BaseDirectory.AppData }
/** Raise this when grading or themes change, so games are studied again. */
const VERSION = 1

export type Book = Record<string, Studied>

export async function readBook(): Promise<Book> {
  if (!(await exists(FILE, at))) return {}
  const text = await readTextFile(FILE, at) // a failed read throws, so an update can't wipe the rest
  try {
    const saved = JSON.parse(text)
    return saved.version === VERSION && saved.games && typeof saved.games === 'object' ? saved.games : {}
  } catch {
    return {} // damaged: the games are studied again
  }
}

/** Writes beside the file, then swaps it in, so quitting can't cut it short. */
export async function writeBook(games: Book) {
  await mkdir('improve', { ...at, recursive: true })
  await writeTextFile(`${FILE}.tmp`, JSON.stringify({ version: VERSION, games }), at)
  await rename(`${FILE}.tmp`, FILE, { oldPathBaseDir: at.baseDir, newPathBaseDir: at.baseDir })
}
