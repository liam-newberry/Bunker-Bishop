// Your rating, kept apart from the saved games, so deleting one never changes it.
import { BaseDirectory, exists, mkdir, readTextFile, rename, writeTextFile } from '@tauri-apps/plugin-fs'
import type { Ledger } from './rating'

const FILE = 'rated.json'
const at = { baseDir: BaseDirectory.AppData }
let writes: Promise<void> = Promise.resolve()

/** Nothing if there is none yet. A file that can't be read throws, so it is never replaced by a fresh start. */
export async function readLedger(): Promise<Ledger | undefined> {
  if (!(await exists(FILE, at))) return
  const text = await readTextFile(FILE, at)
  let saved
  try {
    saved = JSON.parse(text)
  } catch {
    // Reported below.
  }
  if (!Number.isFinite(saved?.rating) || !Array.isArray(saved.games)) throw new Error('the rating file is damaged')
  return saved
}

/** One write at a time, beside the file and then swapped in. */
export function writeLedger(ledger: Ledger) {
  const text = JSON.stringify(ledger)
  writes = writes.catch(() => {}).then(async () => {
    await mkdir('', { ...at, recursive: true })
    await writeTextFile(`${FILE}.tmp`, text, at)
    await rename(`${FILE}.tmp`, FILE, { oldPathBaseDir: at.baseDir, newPathBaseDir: at.baseDir })
  })
  return writes
}
