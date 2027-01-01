// Saved games: PGN files in the app's own data folder, plus files the user picks.
import { android } from './android'
import { invoke } from '@tauri-apps/api/core'
import { open, save } from '@tauri-apps/plugin-dialog'
import { BaseDirectory, exists, mkdir, readDir, readTextFile, remove, rename, stat, writeFile, writeTextFile } from '@tauri-apps/plugin-fs'
import { onClosing } from './closing'
import { setAside } from './jsonFile'
import { fromPgn, toPgn } from './pgn/pgn'
import { overall } from './review/accuracy'
import type { Ratings, Scale } from './review/rating'
import { packRatings, packReview, reviewName, unpackRatings, unpackReview } from './review/store'
import { GRADING, renewed, summarise, upToDate, type Summary } from './saved'
import type { GameRecord, ReviewedMove } from './types'

const DIR = 'games'
const inAppData = { baseDir: BaseDirectory.AppData }
/** Android knows downloaded files by a type, not by their ending, and often has none for these. So there every file can be picked. */
const PGN = android ? undefined : [{ name: 'Chess game', extensions: ['pgn'] }]
/** Android calls a cancelled picker an error. */
const cancelled = (error: unknown) => {
  if (String(error).includes('File picker cancelled')) return null
  throw error
}

const names = new WeakMap<GameRecord, string>() // so each game keeps one file
const deleted = new Set<string>() // a game deleted mid-play stays deleted
const unsaved = new Map<string, string>() // the newest text of each game, until it is on disk
const firsts = new Map<string, () => Promise<unknown>>() // what has to be on disk before a new game's file
const ended = new Map<string, GameRecord>() // finished games already read: they don't change any more
let writes: Promise<void> = Promise.resolve()

/** Writes run one at a time, so an older copy of a game can't land last. */
const queue = (write: () => Promise<void>) => (writes = writes.catch(() => {}).then(write))

/** Writes beside the file, then swaps it in, so a failed write can't cut it short. */
async function replace(path: string, text: string) {
  await writeTextFile(`${path}.tmp`, text, inAppData)
  await rename(`${path}.tmp`, path, { oldPathBaseDir: inAppData.baseDir, newPathBaseDir: inAppData.baseDir })
}

/** Resolves once everything asked for so far is on disk (errors go to the caller of the write). */
export const settled = () => writes.catch(() => {})

const write = (name: string) =>
  queue(async () => {
    if (deleted.has(name)) return
    await firsts.get(name)?.() // if it fails, the next save asks again
    firsts.delete(name)
    const text = unsaved.get(name)
    if (text === undefined || deleted.has(name)) return // a newer save already took it along
    await mkdir(DIR, { ...inAppData, recursive: true })
    await replace(`${DIR}/${name}`, text)
    ended.delete(name)
    listing = undefined
    if (unsaved.get(name) === text) unsaved.delete(name)
  })

/** Gets every game onto the disk, trying again those that failed. Throws if one still can't be saved. */
export async function flush() {
  await settled()
  for (const name of [...unsaved.keys()]) await write(name)
}
onClosing(flush)

/** Call after every move: it rewrites the same file. A new file waits for `first`, which notes what the game is for:
 *  if the app stops in between, a note without a game does no harm, but a game without its note would not count. */
export function saveGame(game: GameRecord, first?: () => Promise<unknown>) {
  // Sorts by time, and is a legal file name everywhere.
  const known = names.get(game)
  const name = known ?? `${new Date().toISOString().replace(/[:.]/g, '-')}.pgn`
  names.set(game, name)
  unsaved.set(name, toPgn(game)) // copied now; the game keeps changing
  if (!known && first) firsts.set(name, first)
  return write(name)
}

/** Lists of saved file names: favorites, and games with a brilliant move, and coached games. */
export type Mark = 'favorites' | 'brilliant' | 'coached'

export async function marked(mark: Mark): Promise<Set<string>> {
  const file = `${mark}.json`
  if (!(await exists(file, inAppData))) return new Set()
  // A failed read throws, so an update can't wipe the list.
  const text = await readTextFile(file, inAppData)
  try {
    const names = JSON.parse(text)
    if (Array.isArray(names)) return new Set(names)
  } catch {
    // Reported below.
  }
  // Set aside, never overwritten, so the next try starts fresh.
  throw new Error(`the list of ${mark} games was damaged. It is set aside as ${await setAside(file)}; a new one starts now.`)
}

export function setMark(mark: Mark, name: string, on: boolean) {
  return queue(async () => {
    if (on && deleted.has(name)) return
    const all = await marked(mark)
    if (on) all.add(name)
    else all.delete(name)
    await mkdir('', { ...inAppData, recursive: true })
    await replace(`${mark}.json`, JSON.stringify([...all]))
  })
}

/** Drops what is damaged in a summary, which is then worked out again. False if nothing is left of it. */
function sound(one: Summary) {
  if (!one || typeof one !== 'object') return false
  const bad = (['accuracy', 'best', 'opening'] as const).filter((key) => one[key] !== undefined && !(key === 'opening' ? typeof one[key] === 'string' : Number.isFinite(one[key])))
  for (const key of bad) delete one[key]
  if (bad.length) delete one.graded
  return true
}

/** Accuracy and opening per game file, kept after a review so the list can show them. */
export async function summaries(): Promise<Record<string, Summary>> {
  if (!(await exists('summaries.json', inAppData))) return {}
  const text = await readTextFile('summaries.json', inAppData) // throws, as above
  try {
    const all = JSON.parse(text)
    if (!all || typeof all !== 'object' || Array.isArray(all)) return {}
    for (const [name, one] of Object.entries<Summary>(all)) {
      if (!sound(one)) {
        delete all[name]
        continue
      }
      // The old ones hold the plain average, so they can be brought up to date without a new review.
      if (!one.scale) Object.assign(one, { scale: 2, ...(one.accuracy !== undefined && { accuracy: Math.round(overall(one.accuracy) * 10) / 10 }) })
    }
    return all
  } catch {
    return {} // damaged: worked out again from the reviews
  }
}

export function setSummary(name: string, summary: Summary | undefined) {
  return queue(async () => {
    if (summary && deleted.has(name)) return
    const all = await summaries()
    if (summary) all[name] = renewed(all[name], summary)
    else delete all[name]
    await mkdir('', { ...inAppData, recursive: true })
    await replace('summaries.json', JSON.stringify(all))
  })
}

/** Works out accuracy and grades the newest way for games whose summary is older, from their kept reviews.
 *  Once for each game. True if any changed. */
export async function renewSummaries(games: Listed[]) {
  const all = await summaries()
  const old = games.flatMap(({ name, game }) => (game && all[name] && !upToDate(all[name]) ? [{ name, game }] : []))
  if (!old.length) return
  const found: [string, Summary | undefined][] = []
  for (const { name, game } of old) {
    try {
      const review = await readReview(game)
      found.push([name, review && summarise(game, review)])
    } catch {
      // Can't be read just now: tried again the next time the app opens.
    }
  }
  if (!found.length) return
  await queue(async () => {
    const all = await summaries() // it may have changed since
    for (const [name, now] of found)
      if (all[name] && !upToDate(all[name])) all[name] = now ? renewed(all[name], now) : { ...all[name], scale: 3, grades: undefined, graded: GRADING } // no review to go by: its accuracy stays
    await replace('summaries.json', JSON.stringify(all))
  })
  return true
}

const reviewFile = (game: GameRecord) => `reviews/${reviewName(game)}`

/** Nothing if there is none or it is damaged. A failed read throws. */
async function readReview(game: GameRecord, depth?: number): Promise<ReviewedMove[] | undefined> {
  if (!(await exists(reviewFile(game), inAppData))) return
  const text = await readTextFile(reviewFile(game), inAppData)
  try {
    return unpackReview(text, game, depth)
  } catch {
    // Damaged.
  }
}

/** The kept review of these moves, if it looked at least this deep. One that can't be read is simply made again. */
export const savedReview = (game: GameRecord, depth?: number) => readReview(game, depth).catch(() => undefined)

/** `name` is the game's file: nothing is kept for a game deleted meanwhile. */
export function keepReview(game: GameRecord, moves: ReviewedMove[], depth: number, name = names.get(game)) {
  const [file, text] = [reviewFile(game), packReview(game, moves, depth)] // copied now; the game may go on
  return queue(async () => {
    if (name && deleted.has(name)) return
    if (await savedReview(game, depth + 1)) return // a deeper one is already there
    await mkdir('reviews', { ...inAppData, recursive: true })
    await replace(file, text)
  })
}

const ratingsFile = (game: GameRecord) => reviewFile(game).replace('.json', '.elo.json')

export async function savedRatings(game: GameRecord, reviewed: ReviewedMove[], scale?: Scale): Promise<Ratings | undefined> {
  try {
    if (await exists(ratingsFile(game), inAppData)) return unpackRatings(await readTextFile(ratingsFile(game), inAppData), game, reviewed, scale)
  } catch {
    // Unreadable: worked out again.
  }
}

export function keepRatings(game: GameRecord, reviewed: ReviewedMove[], ratings: Ratings, scale?: Scale, name = names.get(game)) {
  const [file, text] = [ratingsFile(game), packRatings(game, reviewed, ratings, scale)]
  return queue(async () => {
    if (name && deleted.has(name)) return
    await mkdir('reviews', { ...inAppData, recursive: true })
    await replace(file, text)
  })
}

/** Deletes a saved game for good, with its marks and its review. `gone` is called as soon as the game itself is. */
export async function deleteGame(name: string, game?: GameRecord, gone = () => {}) {
  deleted.add(name)
  try {
    await queue(() => remove(`${DIR}/${name}`, inAppData))
  } catch (error) {
    deleted.delete(name) // still there, so keep saving it
    throw error
  }
  unsaved.delete(name)
  firsts.delete(name)
  ended.delete(name)
  listing = undefined
  gone()
  // Marks or a review left behind do no harm: the game is gone, and that is what counts.
  for (const mark of ['favorites', 'brilliant', 'coached'] as const) await setMark(mark, name, false).catch(() => {})
  await setSummary(name, undefined).catch(() => {})
  if (game)
    for (const file of [reviewFile(game), ratingsFile(game)])
      await queue(async () => void ((await exists(file, inAppData)) && (await remove(file, inAppData)))).catch(() => {})
}

/** Keeps a reopened game writing to the file it came from. */
export const adopt = (game: GameRecord, name: string) => void names.set(game, name)

/** The file a game played this session is saved in. */
export const fileOf = (game: GameRecord) => names.get(game)

/** One saved game. Nothing if it is not there, and no game if the file is damaged. A failed read throws. */
export async function readGame(name: string): Promise<{ game?: GameRecord } | undefined> {
  if (!(await exists(`${DIR}/${name}`, inAppData))) return
  const text = await readTextFile(`${DIR}/${name}`, inAppData)
  try {
    return { game: fromPgn(text) }
  } catch {
    return {}
  }
}

/** File names, newest first. */
async function gameFiles() {
  if (!(await exists(DIR, inAppData))) return []
  return (await readDir(DIR, inAppData)).map((e) => e.name).filter((n) => n.endsWith('.pgn')).sort().reverse()
}

/** The newest saved game. No game if it is damaged. */
export async function newestGame(): Promise<{ name: string; game?: GameRecord } | undefined> {
  const [name] = await gameFiles()
  const found = name && (await readGame(name))
  return found ? { name, ...found } : undefined
}

export type Listed = { name: string; game: GameRecord; error?: undefined } | { name: string; error: string; game?: undefined }
let listing: Promise<Listed[]> | undefined // under way, and nothing was written since it began

/** Newest first. A file that can't be read is listed with its error. Several screens ask at once, so they share the work. */
export async function listGames(): Promise<Listed[]> {
  const mine = (listing ??= readAll())
  try {
    return [...(await mine)]
  } finally {
    if (listing === mine) listing = undefined
  }
}

async function readAll() {
  const names = await gameFiles()
  const found: Listed[] = Array(names.length)
  let next = 0
  const reader = async () => {
    for (let i = next++; i < names.length; i = next++) found[i] = await readListed(names[i])
  }
  await Promise.all(Array.from({ length: 32 }, reader)) // thousands at once would hold up everything else
  return found
}

async function readListed(name: string): Promise<Listed> {
  try {
    const known = ended.get(name)
    if (known) return { name, game: known }
    const game = fromPgn(await readTextFile(`${DIR}/${name}`, inAppData))
    if (game.result !== '*') ended.set(name, game)
    return { name, game }
  } catch (error) {
    return { name, error: String(error) }
  }
}

/** The text of a chosen PGN file, or nothing if the user cancels the file picker. */
export async function openGame() {
  const path = await open({ filters: PGN, multiple: false, directory: false }).catch(cancelled)
  if (!path) return
  // Check the size before reading, so a huge file can't freeze the app. Room for thousands of games.
  // Android can't tell the size safely, so there our own command reads no further than this.
  if (android) return invoke<string>('read_picked', { uri: path })
  if ((await stat(path)).size > 20 * 1024 * 1024) throw new Error('PGN file is over 20 MB')
  return readTextFile(path)
}

export async function exportGame(game: GameRecord, text = toPgn(game)) {
  const path = await save({ filters: PGN, defaultPath: `bunker-bishop-${game.date}.pgn` }).catch(cancelled)
  if (path) await writeTextFile(path, text)
  return !!path // false if the user cancelled
}

/** Saves the picture of a review wherever the user likes. */
export async function exportPicture(game: GameRecord, png: Uint8Array) {
  const path = await save({ filters: [{ name: 'Picture', extensions: ['png'] }], defaultPath: `bunker-bishop-${game.date}.png` }).catch(cancelled)
  if (path) await writeFile(path, png)
  return !!path
}
