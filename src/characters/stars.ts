// Three stars to win from every named bot, worked out from the saved games. No DOM.
import { KIND, type Award, type Finished } from '../awards/awards'
import { botOf, earnedAccuracy, fromStart, outcome } from '../saved'
import { CHARACTERS } from './characters'

const SHARP = 55 // accuracy, in percent

const GOALS: { about: string; met: (f: Finished) => boolean }[] = [
  { about: 'Win', met: () => true },
  { about: 'Win with a clock', met: ({ game }) => !!game.timeControl.baseMs },
  { about: `Win with ${SHARP}% accuracy`, met: ({ summary }) => earnedAccuracy(summary) >= SHARP },
]
export const STARS = CHARACTERS.length * GOALS.length

/** Each star is an award of its own: earned, or not yet. */
export type Stars = Record<string, Award[]>

/** Given finished games, oldest first. Coached games and games from a set position don't count. */
export function stars(all: Finished[]): Stars {
  const wins = all.filter(({ game }) => fromStart(game) && outcome(game) === 'win')
  return Object.fromEntries(
    CHARACTERS.map(({ name }) => [
      name,
      GOALS.map(({ about, met }) => {
        const first = wins.find((f) => botOf(f.game)?.name === name && met(f))
        return { name: `${name}: ${about.toLowerCase()}`, about, icon: KIND.star, goal: 1, have: first ? 1 : 0, date: first?.game.date }
      }),
    ]),
  )
}
