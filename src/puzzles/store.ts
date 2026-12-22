import { jsonFile } from '../jsonFile'
import { parse, type Puzzle, type Saved } from './puzzles'

export const { read: readPuzzles, write: writePuzzles } = jsonFile<Saved>('puzzles.json', 'puzzle rating', (saved) => Number.isFinite(saved?.rating) && Array.isArray(saved.tries))

let set: Promise<Puzzle[]> | undefined
/** The puzzles that come with the app. Read once, when first needed. */
export function allPuzzles() {
  set ??= fetch('/puzzles.csv')
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`error ${r.status}`))))
    .then(parse)
  set.catch(() => (set = undefined)) // so it can be tried again
  return set
}
