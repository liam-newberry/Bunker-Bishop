// Everything the app keeps, in one file, and putting it back. No DOM.
import { BaseDirectory, exists, mkdir, readDir, readTextFile, remove, rename, writeTextFile } from '@tauri-apps/plugin-fs'

const at = { baseDir: BaseDirectory.AppData }
/** A restore is written here whole, then carried out when the app starts, before anything else reads or writes. */
const NEXT = 'restore.json'
/** What was there before the last restore. */
const BEFORE = 'before-restore.json'
const DIRS = ['games', 'reviews', 'improve', 'online']
/** The only files a backup may hold, so a strange one can't write anywhere else. */
const OURS = /^(games\/[\w-][\w.-]*\.pgn|((reviews|improve|online)\/)?[\w-][\w.-]*\.json)$/
const ours = (path: string) => OURS.test(path) && path !== NEXT && path !== BEFORE

export interface Backup {
  app: 'Bunker Bishop'
  version: 1
  made: string // "2026-12-25"
  files: Record<string, string>
  settings: Record<string, string>
}

/** Does something for each, a few at a time: thousands at once would hold up the app. */
async function each<T>(all: T[], work: (one: T) => Promise<unknown>) {
  let next = 0
  const worker = async () => {
    while (next < all.length) await work(all[next++])
  }
  await Promise.all(Array.from({ length: 32 }, worker))
}

async function listFiles() {
  const names = async (dir: string) => ((await exists(dir, at)) ? (await readDir(dir, at)).filter((e) => e.isFile).map((e) => e.name) : [])
  const all = await names('')
  for (const dir of DIRS) all.push(...(await names(dir)).map((name) => `${dir}/${name}`))
  return all.filter(ours)
}

/** Save everything first: this takes what is on disk. */
export async function collect(): Promise<Backup> {
  const files: Backup['files'] = {}
  await each(await listFiles(), async (path) => (files[path] = await readTextFile(path, at)))
  return { app: 'Bunker Bishop', version: 1, made: new Date().toLocaleDateString('sv'), files, settings: { ...localStorage } }
}

const texts = (all: unknown): all is Record<string, string> => !!all && typeof all === 'object' && !Array.isArray(all) && Object.values(all).every((text) => typeof text === 'string')

/** Reads a backup file. Throws a message to show if it isn't one. */
export function parse(text: string): Backup {
  let found: Backup | undefined
  try {
    found = JSON.parse(text)
  } catch {
    // Said below.
  }
  if (found?.app !== 'Bunker Bishop' || !texts(found.files) || !texts(found.settings)) throw new Error('that is not a Bunker Bishop backup, or it is damaged')
  if (found.version !== 1) throw new Error('that backup was made by a newer version of Bunker Bishop. Update the app first')
  if (!Object.keys(found.files).every(ours)) throw new Error('that backup holds files that are not from Bunker Bishop')
  return found
}

export const gamesIn = ({ files }: Backup) => Object.keys(files).filter((path) => path.startsWith('games/')).length

async function put(path: string, text: string) {
  await writeTextFile(`${path}.tmp`, text, at)
  await rename(`${path}.tmp`, path, { oldPathBaseDir: at.baseDir, newPathBaseDir: at.baseDir })
}

/** Gets a restore ready, and keeps a copy of what is there now, unless that is only half of a restore. The next start
 *  of the app carries it out. */
export async function prepare(backup: Backup, copy = true) {
  await mkdir('', { ...at, recursive: true })
  const text = JSON.stringify(backup)
  const now = copy && JSON.stringify(await collect())
  await writeTextFile(`${NEXT}.tmp`, text, at) // before the copy: `backup` may be that copy
  if (now) await put(BEFORE, now)
  await rename(`${NEXT}.tmp`, NEXT, { oldPathBaseDir: at.baseDir, newPathBaseDir: at.baseDir })
}

/** What was there before the last restore, if there was one. */
export const previous = async () => ((await exists(BEFORE, at)) ? parse(await readTextFile(BEFORE, at)) : undefined)

export const waiting = () => exists(NEXT, at)

/** Carries out the restore that is ready. Stopping halfway does no harm: the next start does it again from the beginning. */
export async function carryOut() {
  const { files, settings } = parse(await readTextFile(NEXT, at))
  for (const dir of DIRS) await mkdir(dir, { ...at, recursive: true })
  await each(Object.entries(files), ([path, text]) => put(path, text))
  await each((await listFiles()).filter((path) => !(path in files)), (path) => remove(path, at))
  localStorage.clear()
  for (const [key, value] of Object.entries(settings)) localStorage.setItem(key, value)
  await remove(NEXT, at)
}

/** Gives up on a restore that can't be carried out. */
export const giveUp = () => remove(NEXT, at)
