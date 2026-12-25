// Whether another try at a mistake solves it. No DOM.
import { winPercent } from './analyse'
import { FAR } from './classify'
import { MATE, type Evaluation } from './engine'

/** `was` is the position before, for the player; `now` the one after the new try, for the opponent. */
export function solves(uci: string, played: string, best: string, was: Evaluation, now: Evaluation): boolean {
  if (uci === played) return false // the mistake itself, however small a second look makes it
  if (uci === best) return true
  // A short mate was there: any move that still mates will do, but winning slowly will not.
  if (was.mate !== undefined && was.mate > 0 && was.mate <= FAR) return now.cp <= -MATE
  // Letting them mate, when that could be helped.
  if (now.cp >= MATE && was.cp > -MATE) return false
  // Within a whisker of the engine's choice.
  return winPercent(was.cp) - winPercent(-now.cp) < 5
}
