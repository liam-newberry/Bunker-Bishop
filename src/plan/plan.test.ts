import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DRILLS } from '../endgames/drills'
import { THEMES, type Studied, type Theme } from '../improve/lessons'
import { LESSONS } from '../lessons/lessons'
import { dayOf } from '../today/today'
import { current, drillOf, GOAL, left, lessonOf, make, mondayOf, tick, worstOf, type Plan } from './plan'

const disk = new Map<string, string>()
vi.mock('@tauri-apps/plugin-fs', () => ({
  BaseDirectory: { AppData: 0 },
  mkdir: async () => {},
  exists: async (path: string) => disk.has(path),
  readTextFile: async (path: string) => disk.get(path)!,
  writeTextFile: async (path: string, text: string) => void disk.set(path, text),
  rename: async (from: string, to: string) => (disk.set(to, disk.get(from)!), disk.delete(from)),
}))

const friday = dayOf('2026.12.25')!
const game = (...themes: Theme[]) => ({ lessons: themes.map((theme) => ({ theme, lost: 20 })) }) as unknown as Studied
const five = (theme: Theme) => Array.from({ length: 5 }, () => game(theme))
const all = Object.fromEntries(LESSONS.map((l) => [l.id, l.steps.length]))
const learned = Object.fromEntries(DRILLS.map((d) => [d.id, { level: 2, due: friday + 9 }]))

describe('the plan', () => {
  it('is not made from games graded the old way', () => {
    const old = five('fork').map((g) => ({ ...g, old: true }) as Studied)
    expect(make(old, {}, {}, friday)).toBeUndefined()
    expect(make([...old, ...five('mate')], {}, {}, friday)).toMatchObject({ theme: 'mate', games: 5 })
  })
  it('is dropped when it names something the app does not have', () => {
    const plan = make(five('fork'), {}, {}, friday)!
    expect(current(plan, friday)).toBe(plan)
    for (const wrong of [{ theme: 'gone' }, { theme: 'toString' }, { puzzles: 'gone' }, { lesson: 'gone' }, { drill: 'gone' }])
      expect(current({ ...plan, ...wrong } as Plan, friday)).toBeUndefined()
  })
  it('has something real to offer for every weakness', () => {
    const themes = readFileSync('public/puzzles.csv', 'utf8').split('\n', 1)[0].split(',')
    for (const theme of Object.keys(THEMES) as Theme[])
      for (const done of [{}, all]) for (let week = 0; week < 12; week++) {
        const plan = make(five(theme), done, done === all ? learned : {}, friday + week * 7)!
        expect(lessonOf(plan)).toBeDefined()
        if (plan.drill) expect(drillOf(plan)).toBeDefined()
        expect(themes).toContain(plan.puzzles)
      }
  })
  it('waits for enough games, and for a mistake', () => {
    expect(make(five('fork').slice(1), {}, {}, friday)).toBeUndefined()
    expect(make(Array.from({ length: 5 }, () => game()), {}, {}, friday)).toBeUndefined()
  })
  it('goes by the newest games, and puts a named weakness before quiet ones', () => {
    const plan = make([...Array.from({ length: 30 }, () => game('quiet', 'quiet', 'fork')), ...Array.from({ length: 90 }, () => game('loose'))], {}, {}, friday)
    expect(plan).toMatchObject({ theme: 'fork', count: 30, games: 30, week: dayOf('2026.12.21') })
  })
  it('moves on to what you have not done', () => {
    expect(make(five('line'), {}, {}, friday)!.lesson).toBe('pin')
    expect(make(five('line'), { pin: all.pin }, {}, friday)).toMatchObject({ lesson: 'skewer', puzzles: 'skewer' })
    const weeks = [0, 7, 14].map((d) => make(five('line'), all, learned, friday + d)!)
    expect(new Set(weeks.map((p) => p.lesson)).size).toBe(3)
  })
  it('teaches defending, not mating, to someone who walks into mate', () => {
    expect(make(five('mate'), {}, {}, friday)).toMatchObject({ lesson: 'defend', puzzles: 'defensiveMove' })
    expect(make(five('mate'), { defend: all.defend }, {}, friday)).toMatchObject({ lesson: 'four-move-mate', puzzles: 'defensiveMove' })
  })
  it('has an endgame only when it has to do with the weakness', () => {
    for (const theme of ['fork', 'loose', 'line', 'mate'] as const) expect(make(five(theme), {}, {}, friday)!.drill).toBeUndefined()
    for (const [theme, group] of [['missedMate', 'Checkmates'], ['pawn', 'Pawn endings']] as const)
      for (const known of [{}, learned]) expect(drillOf(make(five(theme), {}, known, friday)!)!.group).toBe(group)
  })
  it('is about the same thing the Improve screen names', () => {
    const games = [...Array.from({ length: 30 }, () => game('fork')), ...Array.from({ length: 90 }, () => game('loose', 'loose'))]
    expect(worstOf(games)!.theme).toBe(make(games, {}, {}, friday)!.theme)
  })
  it('knows what is left, with an endgame and without', () => {
    const plan = make(five('fork'), {}, {}, friday)!
    expect(left(plan)).toEqual(['lesson', 'puzzles'])
    expect(left({ ...plan, lessonDone: true, solved: Array(GOAL).fill('a') })).toEqual([])
    expect(left({ ...make(five('missedMate'), {}, {}, friday)!, lessonDone: true })).toEqual(['puzzles', 'drill'])
  })
  it('ticks off only what is in it, each puzzle once', () => {
    const plan = make(five('fork'), all, learned, friday)! // done before, and still to do this week
    expect(plan.lessonDone ?? plan.drillDone).toBeUndefined()
    expect(tick(plan, { lesson: 'pin' })).toBe(plan)
    expect(tick(plan, { puzzle: 'a', themes: ['pin'] })).toBe(plan)
    expect(tick(plan, { lesson: 'fork' }).lessonDone).toBe(true)
    expect(tick(plan, { drill: DRILLS[0].id })).toBe(plan)
    const mate = make(five('missedMate'), {}, {}, friday)!
    expect(tick(mate, { drill: mate.drill! }).drillDone).toBe(true)
    let now = tick(tick(plan, { puzzle: 'a', themes: ['fork'] }), { puzzle: 'a', themes: ['fork'] })
    expect(now.solved).toEqual(['a'])
    for (let i = 0; i < 20; i++) now = tick(now, { puzzle: `${i}`, themes: ['fork'] })
    expect(now.solved).toHaveLength(GOAL)
  })
  it('lasts from Monday to Sunday', () => {
    const plan = make(five('fork'), {}, {}, friday)!
    expect(current(plan, mondayOf(friday))).toBe(plan)
    expect(current(plan, friday + 2)).toBe(plan)
    expect(current(plan, friday + 3)).toBeUndefined()
    expect(current({ ...plan, lesson: 'gone' }, friday)).toBeUndefined()
  })
})

describe('the plan file', () => {
  const saved = () => JSON.parse(disk.get('plan.json')!) as Plan
  beforeEach(() => (disk.clear(), vi.resetModules(), vi.useFakeTimers({ now: new Date(2026, 11, 25, 9) })))
  it('keeps one plan all week, then makes the next', async () => {
    const { weekPlan } = await import('./store')
    expect(await weekPlan(() => undefined)).toBeUndefined()
    expect(disk.size).toBe(0)
    await weekPlan(() => make(five('fork'), {}, {}, friday))
    expect((await weekPlan(() => make(five('loose'), {}, {}, friday)))!.theme).toBe('fork')
    vi.setSystemTime(new Date(2026, 11, 28, 9))
    expect((await weekPlan(() => make(five('loose'), {}, {}, friday + 3)))!.theme).toBe('loose')
  })
  it('loses nothing when two things finish at once', async () => {
    const { did, weekPlan } = await import('./store')
    expect(await did({ lesson: 'fork' })).toBeUndefined() // no plan yet
    await weekPlan(() => make(five('fork'), {}, {}, friday))
    await Promise.all([did({ puzzle: 'a', themes: ['fork'] }), did({ puzzle: 'b', themes: ['fork'] }), did({ lesson: 'fork' })])
    expect(saved()).toMatchObject({ solved: ['a', 'b'], lessonDone: true })
  })
  it('is not replaced when it cannot be read', async () => {
    const { weekPlan } = await import('./store')
    disk.set('plan.json', '{')
    await expect(weekPlan(() => make(five('fork'), {}, {}, friday))).rejects.toThrow('damaged')
    expect(disk.get('plan.json.damaged')).toBe('{')
  })
})
