// One small file of the app's own, kept as JSON.
import { BaseDirectory, exists, mkdir, readTextFile, rename, writeTextFile } from '@tauri-apps/plugin-fs'
import { onClosing } from './closing'

const at = { baseDir: BaseDirectory.AppData }

/** Moves a damaged file out of the way, never over an earlier one. Gives its new name. */
export async function setAside(file: string) {
  let to = `${file}.damaged`
  for (let n = 2; await exists(to, at); n++) to = `${file}.${n}.damaged`
  await rename(file, to, { oldPathBaseDir: at.baseDir, newPathBaseDir: at.baseDir })
  return to
}

/** `what` names it in messages. */
export function jsonFile<T>(file: string, what: string, valid: (saved: any) => boolean) {
  let writes: Promise<void> = Promise.resolve()
  let text: string // the newest
  const put = () =>
    (writes = writes.catch(() => {}).then(async () => {
      const newest = text
      await mkdir('', { ...at, recursive: true })
      await writeTextFile(`${file}.tmp`, newest, at)
      await rename(`${file}.tmp`, file, { oldPathBaseDir: at.baseDir, newPathBaseDir: at.baseDir })
    }))
  /** Waits for the writing. One that failed is tried again now. */
  const settled = () => writes.catch(put)
  onClosing(settled)
  return {
    settled,
    /** Nothing if there is none yet. A damaged file is set aside, never overwritten, so the next try starts fresh. */
    async read(): Promise<T | undefined> {
      await writes.catch(() => {})
      if (!(await exists(file, at))) return
      const found = await readTextFile(file, at)
      try {
        const saved = JSON.parse(found)
        if (valid(saved)) return saved
      } catch {
        // Reported below.
      }
      throw new Error(`the ${what} file was damaged. It is set aside as ${await setAside(file)}; open this again to start fresh.`)
    },
    /** One write at a time, beside the file and then swapped in. */
    write(data: T) {
      text = JSON.stringify(data)
      return put()
    },
  }
}
