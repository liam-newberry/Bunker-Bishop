// The openings the trainer teaches. No DOM.
// A line is written in chess notation, and {why} follows the move it explains. A move is explained
// the first time it comes up. Every line ends on your move, and a position always has the same
// answer within one opening. A line with `alt` is another way to play it: it only has to agree
// with itself, and is remembered under that name.
import { BLACK } from './black'
import { WHITE } from './white'

export interface Variation { name: string; about: string; line: string; alt?: string }
export interface Opening {
  id: string; name: string; side: 'white' | 'black'
  idea: string
  goal: string
  plans: string[]
  watch: string
  /** Where it begins, for finding its named variations. */
  roots: string[]
  /** How the names of its variations start. Other openings can be reached from there too. */
  named: string[]
  lines: Variation[]
}

export const OPENINGS: Opening[] = [...WHITE, ...BLACK]
