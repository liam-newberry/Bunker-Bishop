// The days you did something: finished a game, solved a puzzle, or practiced.
import { jsonFile } from '../jsonFile'
import { today } from '../practice/puzzles'
import { getPref, setPref } from '../prefs'
import { daysWith } from './today'

const file = jsonFile<number[]>('days.json', 'days', (saved) => Array.isArray(saved) && saved.every(Number.isInteger))

let ready: Promise<unknown> = Promise.resolve()
/** Once ever, at launch: the days from before days were counted, by the dates of games finished by then. A game's date
 *  is the day it began, so games that end later must not be looked at this way. */
export function backfill(dates: () => Promise<string[]>) {
  if (getPref('backfilled')) return
  ready = (async () => {
    const all = daysWith(await load(), await dates())
    await file.write([...all])
    known = all
    setPref('backfilled', 'yes')
  })().catch(() => {}) // the next launch tries again
}

let known: Set<number> | undefined
export const readDays = async () => (await ready, load())
async function load() {
  if (!known) {
    const saved = await file.read()
    known ??= new Set(saved)
  }
  return known
}

const endings = jsonFile<Record<string, string>>('ended.json', 'finish dates', (saved) => !!saved && typeof saved === 'object' && !Array.isArray(saved))
let ends: Record<string, string> | undefined
/** The day each saved game ended, "2026.12.25", for those that began on another day. */
export async function readEnds() {
  if (!ends) {
    const saved = await endings.read()
    ends ??= saved ?? {}
  }
  return ends
}
export async function endedOn(file: string, date: string) {
  const all = await readEnds()
  all[file] = date
  await endings.write(all)
}

/** Call when something was finished. Only the first of the day is written. */
export async function trained() {
  const day = today() // the day it was finished, however long the rest takes
  const days = await readDays()
  if (days.has(day)) return
  days.add(day)
  try {
    await file.write([...days])
  } catch (error) {
    days.delete(day) // so the next one tries again
    throw error
  }
}
