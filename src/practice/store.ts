// How each puzzle went, in one file.
import { BaseDirectory, exists, mkdir, readTextFile, rename, writeTextFile } from '@tauri-apps/plugin-fs'
import { onClosing } from '../closing'
import { record, type Progress } from './puzzles'

const FILE = 'improve/practice.json'
const at = { baseDir: BaseDirectory.AppData }

let writes: Promise<unknown> = Promise.resolve()
onClosing(() => writes)

/** Waits for what is being written, so a quick return can't see older progress. */
export const readProgress = async () => (await writes.catch(() => {}), read())

async function read(): Promise<Progress> {
  if (!(await exists(FILE, at))) return {}
  const text = await readTextFile(FILE, at) // a failed read throws, so a save can't wipe the progress
  try {
    const saved = JSON.parse(text)
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
  } catch {
    return {}
  }
}

/** Adds one answer to the progress on disk, one at a time, so none replaces another. */
export function keepAnswer(id: string, unaided: boolean, day: number) {
  const next = writes.catch(() => {}).then(async () => write(record(await read(), id, unaided, day)))
  writes = next
  return next
}

async function write(progress: Progress) {
  await mkdir('improve', { ...at, recursive: true })
  await writeTextFile(`${FILE}.tmp`, JSON.stringify(progress), at)
  await rename(`${FILE}.tmp`, FILE, { oldPathBaseDir: at.baseDir, newPathBaseDir: at.baseDir })
}
