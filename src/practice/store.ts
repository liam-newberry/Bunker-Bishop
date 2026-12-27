// How each puzzle went, in one file.
import { BaseDirectory, exists, mkdir, readTextFile, rename, writeTextFile } from '@tauri-apps/plugin-fs'
import { onClosing } from '../closing'
import { record, type Progress } from './puzzles'

const FILE = 'improve/practice.json'
const at = { baseDir: BaseDirectory.AppData }

let writes: Promise<unknown> = Promise.resolve()
let owed: Parameters<typeof keepAnswer>[] = [] // answers not on disk yet
/** One at a time, so none replaces another. Answers that could not be saved go along with the next. */
const save = () =>
  (writes = writes.catch(() => {}).then(async () => {
    const mine = [...owed]
    if (!mine.length) return
    await write(mine.reduce((all, answer) => record(all, ...answer), await read()))
    owed = owed.slice(mine.length)
  }))
onClosing(save)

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

/** Adds one answer to the progress on disk. */
export function keepAnswer(id: string, unaided: boolean, day: number, seen: string[]): Promise<unknown> {
  owed.push([id, unaided, day, seen])
  return save()
}

async function write(progress: Progress) {
  await mkdir('improve', { ...at, recursive: true })
  await writeTextFile(`${FILE}.tmp`, JSON.stringify(progress), at)
  await rename(`${FILE}.tmp`, FILE, { oldPathBaseDir: at.baseDir, newPathBaseDir: at.baseDir })
}
