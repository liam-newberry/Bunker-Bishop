import { jsonFile } from '../jsonFile'
import { parse, type Puzzle, type Saved } from './puzzles'

const isTry = (t: any) => typeof t?.id === 'string' && typeof t.date === 'string' && Number.isFinite(t.rating) && Number.isFinite(t.botElo) && [0, 1].includes(t.score)
export const isSaved = (saved: any) => Number.isFinite(saved?.rating) && Array.isArray(saved.tries) && saved.tries.every(isTry)

export const { read: readPuzzles, write: writePuzzles } = jsonFile<Saved>('puzzles.json', 'puzzle rating', isSaved)

let set: Promise<Puzzle[]> | undefined
/** The puzzles that come with the app. Read once, when first needed. */
export function allPuzzles() {
  set ??= fetch('/puzzles.csv')
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`error ${r.status}`))))
    .then(parse)
  set.catch(() => (set = undefined)) // so it can be tried again
  return set
}
