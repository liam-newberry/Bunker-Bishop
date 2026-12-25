// Your rating, kept apart from the saved games, so deleting one never changes it.
import { jsonFile } from '../jsonFile'
import type { Ledger } from './rating'

const isEntry = (e: any) => Number.isFinite(e?.rating) && Number.isFinite(e.botElo) && [0, 0.5, 1].includes(e.score) && typeof e.date === 'string'
const isPending = (p: any) => typeof p?.file === 'string' && typeof p.opponent === 'string' && Number.isFinite(p.botElo)
export const isLedger = (saved: any) =>
  Number.isFinite(saved?.rating) && Array.isArray(saved.games) && saved.games.every(isEntry) && (saved.pending === undefined || isPending(saved.pending))

export const { read: readLedger, write: writeLedger } = jsonFile<Ledger>('rated.json', 'rating', isLedger)
