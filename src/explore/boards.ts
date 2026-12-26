// Analysis boards kept between launches. No DOM.
import { jsonFile } from '../jsonFile'

/** Where it began, the line on screen, and which of its moves was shown. `lines` has every line, if there is more than one. */
export interface Board { start: string; moves: string[]; at: number; lines?: string[][] }
export interface Named extends Board { name: string; date: string }
/** `last` is the board as you left it, named or not. */
export interface Boards { last?: Board; boards: Named[] }

const isLine = (l: any) => Array.isArray(l) && l.every((m) => typeof m === 'string')
const isBoard = (b: any) => typeof b?.start === 'string' && isLine(b.moves) && Number.isInteger(b.at) && (b.lines === undefined || (Array.isArray(b.lines) && b.lines.every(isLine)))

export const boardsFile = jsonFile<Boards>('analysis.json', 'analysis', (saved) =>
  Array.isArray(saved?.boards) && saved.boards.every((b: any) => isBoard(b) && typeof b.name === 'string' && typeof b.date === 'string') && (saved.last === undefined || isBoard(saved.last)))

/** A name no saved board has yet. */
export function freeName(all: Named[], wanted: string): string {
  let name = wanted
  for (let n = 2; all.some((b) => b.name === name); n++) name = `${wanted} ${n}`
  return name
}

/** The newest first. The same name replaces the old one. */
export const put = (all: Named[], board: Named): Named[] => [board, ...all.filter((b) => b.name !== board.name)]
