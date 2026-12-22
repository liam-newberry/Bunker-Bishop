import { expect, it } from 'vitest'
import { isStyle } from '../bot/style'
import { Game, resumeOptions } from '../game/game'
import { fromPgn, toPgn } from '../pgn/pgn'
import { botOf } from '../saved'
import { history } from '../stats/stats'
import type { GameRecord } from '../types'
import { characterNamed, CHARACTERS, createTalk, momentOf } from './characters'
import { FACES } from './faces'

const never = { load: async () => {}, move: () => new Promise<never>(() => {}) }
const against = (black: string, moves = '1. e4 e5', result = '1-0') => fromPgn(`[White "You"]\n[Black "${black}"]\n[Result "${result}"]\n\n${moves} ${result}`)

it('gives every bot a face, a playable rating and something to say', () => {
  expect(new Set(CHARACTERS.map((c) => c.name)).size).toBe(CHARACTERS.length)
  expect(Object.keys(FACES)).toEqual(CHARACTERS.map((c) => c.name))
  for (const c of CHARACTERS) {
    expect(c.name).toMatch(/^[A-Z][a-z]+$/) // or its saved games can't be read back
    expect(c.elo >= 600 && c.elo <= 2600 && isStyle(c.style)).toBe(true)
    for (const lines of Object.values(c.says)) {
      expect(lines.length).toBeGreaterThan(0)
      for (const line of lines) expect(line.length, line).toBeLessThanOrEqual(60) // fits the bubble
    }
  }
})

it('reads bots back from saved names, and never mistakes a player for one', () => {
  expect(botOf(against('Bot (1500)'))).toEqual({ name: undefined, elo: 1500 })
  expect(botOf(against('Bot Rosie (1000)'))).toEqual({ name: 'Rosie', elo: 1000 })
  for (const name of ['Rosie (1000)', 'BotRosie (1000)', 'Bot_Rosie (1000)', 'Rosie']) {
    expect(botOf(against(name))).toBeUndefined()
    expect(history([against(name)])).toEqual([])
    expect(resumeOptions(against(name, '1. e4', '*'))).toBeUndefined()
  }
  expect(history([against('Bot Rosie (1000)')])).toMatchObject([{ botElo: 1000, score: 1 }])
})

it('carries on a game with the same bot and style', () => {
  const options = { playerColor: 'white', playerElo: 1300, botElo: 1300, timeControl: { baseMs: 0, incrementMs: 0 }, character: 'Flint', style: 'Attacker' } as const
  const game = new Game(options, never, () => 0, () => {}, () => {})
  game.playerMove('e2e4')
  game.close()
  expect(game.record.black).toBe('Bot Flint (1300)')
  expect(resumeOptions(fromPgn(toPgn(game.record)))).toMatchObject({ character: 'Flint', style: 'Attacker', botElo: 1300 })
})

it('notices what happened, from the bot’s side', () => {
  const after = (moves: string, bot: 'white' | 'black' = 'black', result = '*') => momentOf(against('Bot (1500)', moves, result) as GameRecord, bot)
  expect(after('1. e4 e5')).toBeUndefined()
  expect(after('1. e4 d5 2. exd5')).toBeUndefined()
  expect(after('1. e4 d5 2. exd5 Qxd5')).toBeUndefined() // a pawn is not worth a word
  expect(after('1. e4 d5 2. exd5 Qxd5 3. Nc3 e5 4. Nxd5')).toBe('lostQueen')
  expect(after('1. e4 d5 2. exd5 Qxd5 3. Nc3 e5 4. Nxd5', 'white')).toBe('tookQueen')
  expect(after('1. e4 e5 2. d4 exd4 3. Qxd4 Qf6 4. Qxf6 Nxf6')).toBeUndefined() // a trade
  for (const bot of ['black', 'white'] as const) {
    expect(after('1. e4 e5 2. d4 exd4 3. Qxd4 Qf6 4. Qxf6', bot)).toBeUndefined() // and as it starts
    expect(after('1. e4 e5 2. d4 exd4 3. Qxd4 Qf6 4. Nf3 Qxd4', bot)).toBeUndefined()
  }
  expect(after('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6')).toBeUndefined()
  expect(after('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6', 'white')).toBe('took')
  expect(after('1. e4 e5 2. d4 Bb4+')).toBe('check')
  expect(after('1. e4 e5 2. d4 Bb4+', 'white')).toBe('checked')
  expect(after('1. e4 e5 2. Nf3 Nf6 3. Bc4 Bc5 4. O-O', 'white')).toBe('castled')
  expect(after('1. e4 e5 2. Nf3 d5 3. exd5 c5 4. dxc6')).toBeUndefined() // en passant
  expect([after('1. e4', 'black', '1-0'), after('1. e4', 'black', '0-1'), after('1. e4', 'black', '1/2-1/2')]).toEqual(['lost', 'won', 'drew'])
})

it('never repeats a line and does not chatter', () => {
  const pip = characterNamed('Pip')!
  const talk = createTalk(pip)
  expect(pip.says.hello).toContain(talk('hello', 0))
  expect(talk('check', 3)).toBeUndefined() // too soon
  const first = talk('check', 10)
  expect(talk('took', 12)).toBeUndefined()
  expect(talk('lostQueen', 12)).toBe(pip.says.lostQueen[0]) // big news anyway
  const second = talk('check', 30)
  expect(new Set([first, second])).toEqual(new Set(pip.says.check))
  expect(talk('check', 60)).toBeUndefined()
  expect(talk(undefined, 90)).toBeUndefined()
})
