// This week's plan, in one file.
import { onClosing } from '../closing'
import { jsonFile } from '../jsonFile'
import { today } from '../practice/puzzles'
import { current, tick, type Did, type Plan } from './plan'

const file = jsonFile<Plan>('plan.json', 'plan', (p) =>
  [p?.week, p?.count, p?.games].every(Number.isInteger) && [p.theme, p.lesson, p.puzzles, p.drill ?? ''].every((s) => typeof s === 'string') && Array.isArray(p.solved) && p.solved.every((s: unknown) => typeof s === 'string') &&
  [p.lessonDone, p.drillDone].every((done) => done === undefined || done === true))

let last: Promise<unknown> = Promise.resolve()
onClosing(() => last.catch(file.settled)) // first the change itself: it may still be reading, with nothing to write yet
/** One change at a time, so two quick ones can't replace each other. */
function change(to: (plan?: Plan) => Plan | undefined): Promise<Plan | undefined> {
  const next = last.catch(() => {}).then(async () => {
    const old = current(await file.read(), today()) // a failed read throws, so it can't be replaced
    const plan = to(old)
    if (plan && plan !== old) await file.write(plan)
    return plan
  })
  last = next
  return next
}

/** This week's plan, made now if there is none yet. */
export const weekPlan = (make: () => Plan | undefined) => change((plan) => plan ?? make())

/** Call when something was finished. It counts if it is in the plan, wherever you did it. */
export const did = (what: Did) => change((plan) => plan && tick(plan, what))
