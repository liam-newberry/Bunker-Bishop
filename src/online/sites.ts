// Downloads public games from chess.com and Lichess, a month at a time. No DOM, no files.
import { lostOnTime, markEnding } from '../pgn/ending'
import { fromPgn } from '../pgn/pgn'
import type { GameRecord } from '../types'

export type Site = 'chesscom' | 'lichess'
export const SITES: Record<Site, string> = { chesscom: 'Chess.com', lichess: 'Lichess' }

/** "2026-12", by UTC. Sorts by time. */
export type Month = string

export interface Account {
  site: Site
  user: string
  oldest?: Month // everything from here
  latest?: Month // to here is downloaded; this month may still get more games
  refreshed?: number // when it last finished
  complete?: boolean // there is nothing older to get
}

export interface OnlineGame {
  id: string
  at: number // when it was played
  white: string
  black: string
  whiteElo: string
  blackElo: string
  result: string
  speed: string
  opening: string
  pgn: string
}

/** Fetches text. Throws an Error with a message to show. */
export type Get = (url: string, onText?: (piece: string) => void) => Promise<string>

const BATCH = 3 // months at a time, when going back
/** Lichess had no games before this, and refuses earlier times. */
const LICHESS_START = 1356998400070

export const validUser = (name: string) => /^[a-z0-9][a-z0-9_-]{1,29}$/i.test(name)

const monthOf = (at: number): Month => new Date(at).toISOString().slice(0, 7)
const startOf = (month: Month) => Date.parse(`${month}-01T00:00:00Z`)
export function addMonths(month: Month, n: number): Month {
  const date = new Date(startOf(month))
  date.setUTCMonth(date.getUTCMonth() + n)
  return monthOf(date.getTime())
}

const tag = (pgn: string, name: string) => new RegExp(`^\\[${name} "(.*)"\\]`, 'm').exec(pgn)?.[1] ?? ''

const entry = (id: string, at: number, speed: string, opening: string, pgn: string): OnlineGame => ({
  id,
  at,
  speed,
  opening,
  pgn,
  white: tag(pgn, 'White'),
  black: tag(pgn, 'Black'),
  whiteElo: tag(pgn, 'WhiteElo').replace('?', ''),
  blackElo: tag(pgn, 'BlackElo').replace('?', ''),
  result: tag(pgn, 'Result'),
})

/** "…/openings/Four-Knights-Game-4...Bc5-5.Bg2" to "Four Knights Game". */
const openingName = (url = '') => decodeURIComponent(url.split('/').pop()!).replace(/(-?\d+\.|\.\.\.).*$/, '').replace(/-/g, ' ')

type Kind = 'new' | 'older'
interface Source {
  /** The months to get, in order; whether they reach the player's first game; and how far they leave us up to date. */
  plan(account: Account, kind: Kind, get: Get, known: Set<string>): Promise<{ months: Month[]; complete?: boolean; through?: Month }>
  games(user: string, month: Month, get: Get, count: (n: number) => void): Promise<OnlineGame[]>
}

const chesscom: Source = {
  async plan({ user, oldest, latest }, kind, get) {
    const { archives } = JSON.parse(await get(`https://api.chess.com/pub/player/${user.toLowerCase()}/games/archives`)) as { archives: string[] }
    const all = archives.map((url) => url.split('/').slice(-2).join('-')).sort()
    if (kind === 'new' && latest) return { months: all.filter((m) => m >= latest) }
    const months = all.filter((m) => !oldest || m < oldest).slice(-BATCH).reverse()
    return { months, complete: !months.length || months[months.length - 1] === all[0] }
  },
  async games(user, month, get) {
    const { games } = JSON.parse(await get(`https://api.chess.com/pub/player/${user.toLowerCase()}/games/${month.replace('-', '/')}`)) as {
      games: { uuid?: string; url: string; end_time: number; rules: string; time_class: string; eco?: string; pgn?: string }[]
    }
    return games
      .filter((g) => g.rules === 'chess' && g.pgn)
      .map((g) => entry(g.uuid ?? g.url, g.end_time * 1000, g.time_class, openingName(g.eco), g.pgn!))
  },
}

const lichessUrl = (user: string, query: string, speeds = 'ultraBullet,bullet,blitz,rapid,classical,correspondence') =>
  `https://lichess.org/api/games/user/${user}?pgnInJson=true&clocks=true&opening=true&perfType=${speeds}&${query}`

type LichessGame = { id: string; createdAt: number; variant: string; speed: string; opening?: { name: string }; pgn: string }
const lines = (text: string) => text.split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line) as LichessGame)

const playable = (g: LichessGame) => g.variant === 'standard' && !!g.pgn

const lichess: Source = {
  async plan({ user, oldest, latest }, kind, get, known) {
    if (kind === 'new' && latest) {
      // Games are filed by when they began, so a slow one from the month before may only now be over.
      const months = []
      const from = addMonths(latest, -1) < oldest! ? oldest! : addMonths(latest, -1)
      for (let m = from; m <= monthOf(Date.now()); m = addMonths(m, 1)) months.push(m)
      // Correspondence games can take far longer. Any from the past year that are not here yet are fetched with their month.
      const year = addMonths(latest, -12)
      const since = Math.max(startOf(year < oldest! ? oldest! : year), LICHESS_START)
      const slow = since < startOf(from) ? lines(await get(lichessUrl(user, `since=${since}&until=${startOf(from) - 1}`, 'correspondence'))) : []
      const late = slow.filter((g) => playable(g) && !known.has(g.id)).map((g) => monthOf(g.createdAt))
      return { months: [...[...new Set(late)].sort(), ...months], through: monthOf(Date.now()) }
    }
    // Skip quiet years: start from the newest game not downloaded yet.
    const until = oldest ? startOf(oldest) - 1 : Date.now()
    const [next] = until < LICHESS_START ? [] : lines(await get(lichessUrl(user, `max=1&until=${until}`)))
    if (!next) return { months: [], complete: true }
    const first = monthOf(next.createdAt)
    const months = Array.from({ length: BATCH }, (_, i) => addMonths(first, -i)).filter((m) => startOf(addMonths(m, 1)) > LICHESS_START)
    return { months, through: latest ?? monthOf(Date.now()) }
  },
  async games(user, month, get, count) {
    const since = Math.max(startOf(month), LICHESS_START)
    let found = 0
    const text = await get(lichessUrl(user, `since=${since}&until=${startOf(addMonths(month, 1)) - 1}`), (piece) => count((found += piece.split('\n').length - 1)))
    return lines(text)
      .filter(playable)
      .map((g) => entry(g.id, g.createdAt, g.speed, g.opening?.name ?? '', g.pgn))
  },
}

/**
 * Gets the account's new games, or an older batch. Each month is kept only once all of it has
 * arrived, and the account only then says so: stopping halfway loses nothing and leaves no gap.
 */
export async function download(
  account: Account,
  kind: Kind,
  get: Get,
  keep: (account: Account, month: Month, games: OnlineGame[]) => Promise<void>,
  progress: (month: Month, count: number) => void = () => {},
  known = new Set<string>(), // the games already here
): Promise<Account> {
  const source = { chesscom, lichess }[account.site]
  let now = { ...account }
  const { months, complete, through } = await source.plan(now, kind, get, known)
  for (const month of months) {
    progress(month, 0)
    const games = await source.games(now.user, month, get, (n) => progress(month, n))
    now = {
      ...now,
      oldest: !now.oldest || month < now.oldest ? month : now.oldest,
      latest: !now.latest || month > now.latest ? month : now.latest,
    }
    await keep(now, month, games.sort((a, b) => b.at - a.at))
  }
  return {
    ...now,
    latest: now.latest && through && through > now.latest ? through : now.latest,
    complete: now.complete || complete,
    refreshed: kind === 'new' ? Date.now() : now.refreshed,
  }
}

export const sideOf = (game: OnlineGame, user: string) => (game.white.toLowerCase() === user.toLowerCase() ? 'white' : 'black')

/** Which side they played, or nothing if neither name is theirs. */
export const playedBy = (game: OnlineGame, user: string) =>
  [game.white, game.black].some((name) => name.toLowerCase() === user.toLowerCase()) ? sideOf(game, user) : undefined
/** A name as it stands in our records. */
export const rated = (name: string, elo: string) => (elo ? `${name} (${elo})` : name)

/** For the review, which finds your side by the name "You". */
export function toRecord(online: OnlineGame, user: string): GameRecord {
  const game = fromPgn(online.pgn)
  const { baseMs, incrementMs } = game.timeControl
  const timed = baseMs + incrementMs > 0 // some games start at zero and only add time
  const side = playedBy(online, user) // neither, if the name was changed since
  const record: GameRecord = {
    ...game,
    white: side === 'white' ? 'You' : rated(game.white, online.whiteElo),
    black: side === 'black' ? 'You' : rated(game.black, online.blackElo),
    // These sites give the time left after each move, not the time it took.
    // For games played over days the number means something else, so leave it out.
    moves: game.moves.map((move, i) => ({
      ...move,
      clockMs: timed ? move.clockMs : 0,
      elapsedMs: timed && move.clockMs ? Math.max(0, (game.moves[i - 2]?.clockMs ?? baseMs) + (i > 1 ? incrementMs : 0) - move.clockMs) : 0,
    })),
  }
  const onTime = lostOnTime(game)
  if (onTime !== undefined) markEnding(record, onTime)
  return record
}
