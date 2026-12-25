// The days you did something: finished a game, solved a puzzle, or practiced.
import { jsonFile } from '../jsonFile'
import { today } from '../practice/puzzles'

const file = jsonFile<number[]>('days.json', 'days', (saved) => Array.isArray(saved) && saved.every(Number.isInteger))

let known: Set<number> | undefined
export async function readDays() {
  if (!known) {
    const saved = await file.read()
    known ??= new Set(saved)
  }
  return known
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
