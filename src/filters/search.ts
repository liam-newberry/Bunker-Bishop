// What the search on the saved-games list understands. No DOM.
import { shortDate } from '../dates'
import { mySide, outcome, timeLabel } from '../saved'
import type { GameRecord } from '../types'

export interface Searchable { about: string; moves: string; facts: string[] }

/** The same words however they are typed: "Grünfeld" and "grunfeld", "Petrov's" and "petrovs". */
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase()

/** These ask about the game itself, so "win" doesn't find every Winawer. */
const FACTS: Record<string, string> = {
  win: 'win', wins: 'win', won: 'win', loss: 'loss', losses: 'loss', lost: 'loss', draw: 'draw', draws: 'draw', drew: 'draw', white: 'white', black: 'black',
}
/** Said in passing, as in "win as white vs pip". */
const PASSING = ['as', 'vs', 'against', 'with']
const SAN = /^(o-o(-o)?|[kqrbn]?[a-h]?[1-8]?x?[a-h][1-8](=[qrbn])?)[+#]?$/
const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' })

export function searchable(game: GameRecord, opening = ''): Searchable {
  const month = /^\d{4}\.(\d\d)\./.exec(game.date)?.[1]
  const long = month && Number(month) >= 1 && Number(month) <= 12 ? MONTH.format(new Date(`2000-${month}-01T00:00:00Z`)) : ''
  return {
    about: plain([game.date, shortDate(game.date), long, game.white, game.black, game.result, game.result === '*' ? 'unfinished' : '', timeLabel(game.timeControl), opening].join(' ')),
    moves: ` ${game.moves.map((m) => m.san).join(' ')}`.toLowerCase(),
    facts: [outcome(game), mySide(game)].filter((f) => f !== undefined),
  }
}

/** Whether a game has every word typed, in any order. Moves typed one after another must be played that way. */
export function matcher(typed: string): (game: Searchable) => boolean {
  const words = plain(typed).split(/\s+/).map((w) => w.replace(/^\d+\.+(?=[a-z])/, '')).filter((w) => w && !/^\d+\.+$/.test(w) && !PASSING.includes(w))
  const tests: ((game: Searchable) => boolean)[] = []
  let line: string[] = []
  const endLine = () => {
    // "Bb5" also finds "Bb5+".
    const moves = new RegExp(` ${line.map((w) => w.replace('+', '\\+') + (/[+#]$/.test(w) ? '' : '[+#]?')).join(' ')}`)
    if (line.length) tests.push((g) => moves.test(g.moves))
    line = []
  }
  for (const word of words) {
    if (SAN.test(word)) {
      line.push(word)
      continue
    }
    endLine()
    const fact = FACTS[word]
    // The start of a word will do, but a number is meant whole: "2" is not the 28th, the clock 3+2 or half a point.
    const number = /^\d+$/.test(word)
    const [before, after] = number ? ['(?:^|[^a-z0-9+/-])', '(?![a-z0-9+/-])'] : ['(?:^|[^a-z0-9])', fact ? '(?![a-z0-9])' : '']
    const found = new RegExp(before + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + after)
    tests.push((g) => (!!fact && g.facts.includes(fact)) || found.test(g.about) || (!number && !fact && g.moves.includes(` ${word}`)))
  }
  endLine()
  return (game) => tests.every((test) => test(game))
}
