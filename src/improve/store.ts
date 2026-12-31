// What was worked out about each game, in one file, so no game is studied twice.
import { BaseDirectory, exists, mkdir, readTextFile, rename, writeTextFile } from '@tauri-apps/plugin-fs'
import type { Studied } from './lessons'

const FILE = 'improve/games.json'
const at = { baseDir: BaseDirectory.AppData }
/** Raise this when grading or themes change, so games are studied again. What was found before stays until then. */
const VERSION = 4

export type Book = Record<string, Studied>

export async function readBook(): Promise<Book> {
  if (!(await exists(FILE, at))) return {}
  const text = await readTextFile(FILE, at) // a failed read throws, so an update can't wipe the rest
  try {
    const saved = JSON.parse(text)
    if (!saved.games || typeof saved.games !== 'object') return {}
    if (saved.version === VERSION) return saved.games
    // Older than 2 had other themes.
    return saved.version === 2 || saved.version === 3 ? Object.fromEntries(Object.entries(saved.games as Book).map(([key, game]) => [key, { ...game, old: true }])) : {}
  } catch {
    return {} // damaged: the games are studied again
  }
}

let writes: Promise<void> = Promise.resolve()
/** One at a time, so no game's result is lost. Nothing is written if `make` gives nothing. */
export const update = (key: string, make: (old?: Studied) => Promise<Studied | undefined>) =>
  (writes = writes.catch(() => {}).then(async () => {
    const book = await readBook()
    const found = await make(book[key])
    if (found) await writeBook({ ...book, [key]: found })
  }))

/** Writes beside the file, then swaps it in, so quitting can't cut it short. */
async function writeBook(games: Book) {
  await mkdir('improve', { ...at, recursive: true })
  await writeTextFile(`${FILE}.tmp`, JSON.stringify({ version: VERSION, games }), at)
  await rename(`${FILE}.tmp`, FILE, { oldPathBaseDir: at.baseDir, newPathBaseDir: at.baseDir })
}
