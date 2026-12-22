// One small file of the app's own, kept as JSON.
import { BaseDirectory, exists, mkdir, readTextFile, rename, writeTextFile } from '@tauri-apps/plugin-fs'

const at = { baseDir: BaseDirectory.AppData }

/** `what` names it in messages. */
export function jsonFile<T>(file: string, what: string, valid: (saved: any) => boolean) {
  let writes: Promise<void> = Promise.resolve()
  return {
    /** Nothing if there is none yet. A damaged file is set aside, never overwritten, so the next try starts fresh. */
    async read(): Promise<T | undefined> {
      await writes.catch(() => {})
      if (!(await exists(file, at))) return
      const text = await readTextFile(file, at)
      try {
        const saved = JSON.parse(text)
        if (valid(saved)) return saved
      } catch {
        // Reported below.
      }
      await rename(file, `${file}.damaged`, { oldPathBaseDir: at.baseDir, newPathBaseDir: at.baseDir })
      throw new Error(`the ${what} file was damaged. It is set aside as ${file}.damaged; open this again to start fresh.`)
    },
    /** One write at a time, beside the file and then swapped in. */
    write(data: T) {
      const text = JSON.stringify(data)
      writes = writes.catch(() => {}).then(async () => {
        await mkdir('', { ...at, recursive: true })
        await writeTextFile(`${file}.tmp`, text, at)
        await rename(`${file}.tmp`, file, { oldPathBaseDir: at.baseDir, newPathBaseDir: at.baseDir })
      })
      return writes
    },
  }
}
