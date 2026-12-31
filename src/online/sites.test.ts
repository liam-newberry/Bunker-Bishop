import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addMonths, download, toRecord, validUser, type Account, type Get, type Month, type OnlineGame } from './sites'

const pgn = (white: string, black: string, moves = '1. e4 { [%clk 0:01:00] } 1... e5 { [%clk 0:00:58] } 2. Nf3 { [%clk 0:00:55] } 2... Nc6 { [%clk 0:00:59] } 1-0', time = '60+2') =>
  `[White "${white}"]\n[Black "${black}"]\n[Result "1-0"]\n[WhiteElo "1500"]\n[BlackElo "1600"]\n[TimeControl "${time}"]\n\n${moves}\n`

/** A pretend site: replies by the start of the address, and remembers what was asked. */
function site(replies: Record<string, string | Error>) {
  const asked: string[] = []
  const get: Get = async (url, onText) => {
    asked.push(url)
    const key = Object.keys(replies).find((k) => url.includes(k))
    const reply = key === undefined ? '' : replies[key]
    if (reply instanceof Error) throw reply
    onText?.(reply)
    return reply
  }
  return { get, asked }
}
function disk() {
  const months = new Map<Month, OnlineGame[]>()
  const accounts: Account[] = []
  return { months, accounts, keep: async (account: Account, month: Month, games: OnlineGame[]) => void (months.set(month, games), accounts.push(account)) }
}

beforeEach(() => void vi.useFakeTimers({ now: Date.UTC(2026, 11, 21) }))
afterEach(() => void vi.useRealTimers())

describe('chess.com', () => {
  const archives = (...months: string[]) => JSON.stringify({ archives: months.map((m) => `https://api.chess.com/pub/player/ann/games/${m}`) })
  const month = (...ids: string[]) =>
    JSON.stringify({ games: ids.map((id, i) => ({ uuid: id, url: id, end_time: 1000 + i, rules: 'chess', time_class: 'blitz', eco: 'https://www.chess.com/openings/Four-Knights-Game-Glek-Variation-4...Bc5-5.Bg2', pgn: pgn('Ann', 'Bo') })) })
  const all = archives('2025/01', '2026/08', '2026/10', '2026/12')
  const ann: Account = { site: 'chesscom', user: 'Ann' }

  it('starts with the last three months played, newest first', async () => {
    const { get, asked } = site({ archives: all, '2026/12': month('a', 'b') })
    const { keep, months } = disk()
    const done = await download(ann, 'new', async (url, onText) => (await get(url, onText)) || month(), keep)
    expect(asked.slice(1).map((u) => u.slice(-7))).toEqual(['2026/12', '2026/10', '2026/08'])
    expect(done).toMatchObject({ oldest: '2026-08', latest: '2026-12', complete: false, refreshed: Date.now() })
    expect(months.get('2026-12')).toMatchObject([{ id: 'b', opening: 'Four Knights Game Glek Variation', whiteElo: '1500', speed: 'blitz' }, { id: 'a' }])
  })

  it('tidies opening names', async () => {
    const { keep, months } = disk()
    await download(ann, 'new', site({ archives: archives('2026/12'), '2026/12': month('a').replace(/Four.*Bg2/, 'Closed-Sicilian-Fianchetto-Variation...4.Bg2') }).get, keep)
    expect(months.get('2026-12')![0].opening).toBe('Closed Sicilian Fianchetto Variation')
  })

  it('refreshes from the newest month it has, and goes back when asked', async () => {
    const have: Account = { ...ann, oldest: '2026-08', latest: '2026-10', refreshed: 5 }
    const again = site({ archives: all, '/games/2': month() })
    expect(await download(have, 'new', again.get, disk().keep)).toMatchObject({ oldest: '2026-08', latest: '2026-12' })
    expect(again.asked.slice(1).map((u) => u.slice(-7))).toEqual(['2026/10', '2026/12'])
    const older = site({ archives: all, '/games/2': month() })
    expect(await download(have, 'older', older.get, disk().keep)).toMatchObject({ oldest: '2025-01', latest: '2026-10', complete: true, refreshed: 5 })
    expect(older.asked.length).toBe(2)
  })

  it('keeps whole months when the connection drops, then carries on', async () => {
    const { keep, months, accounts } = disk()
    await expect(download(ann, 'new', site({ archives: all, '2026/12': month('a'), '2026/10': new Error('gone') }).get, keep)).rejects.toThrow('gone')
    expect([...months.keys()]).toEqual(['2026-12'])
    const kept = accounts[accounts.length - 1]
    expect(kept).toMatchObject({ oldest: '2026-12', latest: '2026-12' })
    const older = site({ archives: all, '/games/2': month() })
    await download(kept, 'older', older.get, keep)
    expect([...months.keys()]).toEqual(['2026-12', '2026-10', '2026-08', '2025-01'])
  })

  it('leaves out variants, and copes with a player who has no games', async () => {
    const { keep, months } = disk()
    await download(ann, 'new', site({ archives: archives('2026/12'), '2026/12': month('a').replace('"rules":"chess"', '"rules":"chess960"') }).get, keep)
    expect(months.get('2026-12')).toEqual([])
    expect(await download(ann, 'new', site({ archives: archives() }).get, keep)).toMatchObject({ complete: true, latest: undefined })
  })
})

describe('Lichess', () => {
  const bo: Account = { site: 'lichess', user: 'bo' }
  const line = (id: string, at: number, variant = 'standard') => JSON.stringify({ id, createdAt: at, variant, speed: 'rapid', opening: { name: 'Italian Game' }, pgn: pgn('Ann', 'bo') }) + '\n'
  const range = (url: string) => ['since', 'until'].map((k) => Number(new URL(url).searchParams.get(k)))

  it('skips quiet years, and then counts as up to date', async () => {
    const at = Date.UTC(2021, 4, 9)
    const { get, asked } = site({ 'max=1': line('x', at), [`since=${Date.UTC(2021, 4, 1)}`]: line('x', at) + line('v', at, 'atomic') })
    const { keep, months } = disk()
    const done = await download(bo, 'new', get, keep)
    expect(done).toMatchObject({ oldest: '2021-03', latest: '2026-12' })
    expect(months.get('2021-05')!.map((g) => g.id)).toEqual(['x'])
    expect(range(asked[1])).toEqual([Date.UTC(2021, 4, 1), Date.UTC(2021, 5, 1) - 1])
  })

  it('looks back a month on refresh, for games that ended late', async () => {
    const { get, asked } = site({})
    await download({ ...bo, oldest: '2026-06', latest: '2026-12' }, 'new', get, disk().keep)
    expect(asked.map((u) => range(u)[0])).toEqual([Date.UTC(2026, 5, 1), Date.UTC(2026, 10, 1), Date.UTC(2026, 11, 1)])
    const first = site({})
    await download({ ...bo, oldest: '2026-12', latest: '2026-12' }, 'new', first.get, disk().keep)
    expect(first.asked.length).toBe(1)
  })

  it('gets the month again of a correspondence game that ended much later', async () => {
    const [old, late] = [line('old', Date.UTC(2026, 6, 2)), line('late', Date.UTC(2026, 7, 9))]
    const all = { 'perfType=correspondence': old + late, [`since=${Date.UTC(2026, 7, 1)}`]: late + line('blitz', Date.UTC(2026, 7, 3)) }
    const have = { ...bo, oldest: '2026-06', latest: '2026-12' }
    const { keep, months } = disk()
    const { get, asked } = site(all)
    const done = await download(have, 'new', get, keep, undefined, new Set(['old']))
    expect(asked[0]).toContain('perfType=correspondence&')
    expect([...months.keys()]).toEqual(['2026-08', '2026-11', '2026-12'])
    expect(months.get('2026-08')!.map((g) => g.id)).toEqual(['late', 'blitz'])
    expect(done).toMatchObject({ oldest: '2026-06', latest: '2026-12' })
    const again = site(all)
    await download(have, 'new', again.get, disk().keep, undefined, new Set(['old', 'late']))
    expect(again.asked.length).toBe(3)
  })

  it('knows when there is nothing older', async () => {
    const have = { ...bo, oldest: '2026-06', latest: '2026-12' }
    expect(await download(have, 'older', site({}).get, disk().keep)).toEqual({ ...have, complete: true, refreshed: undefined })
    const start = site({})
    await download({ ...have, oldest: '2012-12' }, 'older', start.get, disk().keep)
    expect(start.asked).toEqual([])
  })

  it('refuses a reply that was cut off', async () => {
    const { keep, months } = disk()
    await expect(download({ ...bo, oldest: '2026-12', latest: '2026-12' }, 'new', site({ since: line('x', 1).slice(0, 60) }).get, keep)).rejects.toThrow()
    expect(months.size).toBe(0)
  })
})

describe('a downloaded game', () => {
  const game = (text: string) => ({ white: 'Ann', black: 'bo', whiteElo: '1500', blackElo: '', pgn: text }) as OnlineGame

  it('is seen from your side, with the time each move took', () => {
    const record = toRecord(game(pgn('Ann', 'bo')), 'BO')
    expect([record.white, record.black]).toEqual(['Ann (1500)', 'You'])
    expect(record.moves.map((m) => m.elapsedMs)).toEqual([0, 2000, 7000, 1000])
    expect(toRecord(game(pgn('Ann', 'bo')), 'ann').white).toBe('You')
  })

  it('keeps the clocks of a game that starts at zero and only adds time', () => {
    const { moves } = toRecord(game(pgn('Ann', 'bo', '1. e4 { [%clk 0:00:01] } 1... e5 { [%clk 0:00:01] } 2. Nf3 { [%clk 0:00:01.5] } 1-0', '0+1')), 'ann')
    expect(moves.map((m) => [m.clockMs, m.elapsedMs])).toEqual([[1000, 0], [1000, 0], [1500, 500]])
  })
  it('has no clock when it was played over days', () => {
    const { timeControl, moves } = toRecord(game(pgn('Ann', 'bo', undefined, '1/259200')), 'ann')
    expect(timeControl.baseMs).toBe(0)
    expect(moves.every((m) => !m.clockMs && !m.elapsedMs)).toBe(true)
  })
})

it('only takes names that are safe in an address and a file name', () => {
  expect(['erik', 'A_b-9'].every(validUser)).toBe(true)
  expect(['', 'a', '../x', 'a b', 'a/b', 'a?b', '-ab', 'é1', 'x'.repeat(31)].some(validUser)).toBe(false)
  expect(addMonths('2026-01', -1)).toBe('2025-12')
})
