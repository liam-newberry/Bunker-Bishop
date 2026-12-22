// How each puzzle went, in one file.
import { BaseDirectory, exists, mkdir, readTextFile, rename, writeTextFile } from '@tauri-apps/plugin-fs'
import type { Progress } from './puzzles'

const FILE = 'improve/practice.json'
const at = { baseDir: BaseDirectory.AppData }

export async function readProgress(): Promise<Progress> {
  if (!(await exists(FILE, at))) return {}
  const text = await readTextFile(FILE, at) // a failed read throws, so a save can't wipe the progress
  try {
    const saved = JSON.parse(text)
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
  } catch {
    return {}
  }
}

export async function writeProgress(progress: Progress) {
  await mkdir('improve', { ...at, recursive: true })
  await writeTextFile(`${FILE}.tmp`, JSON.stringify(progress), at)
  await rename(`${FILE}.tmp`, FILE, { oldPathBaseDir: at.baseDir, newPathBaseDir: at.baseDir })
}
