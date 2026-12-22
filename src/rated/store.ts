// Your rating, kept apart from the saved games, so deleting one never changes it.
import { jsonFile } from '../jsonFile'
import type { Ledger } from './rating'

export const { read: readLedger, write: writeLedger } = jsonFile<Ledger>('rated.json', 'rating', (saved) => Number.isFinite(saved?.rating) && Array.isArray(saved.games))
