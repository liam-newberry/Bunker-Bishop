import { describe, expect, it } from 'vitest'
import type { GameRecord } from '../types'
import { createAhead } from './ahead'
import { analyse } from './analyse'
import type { Engine } from './engine'
import { fromUci } from './fixtures'
import { createGate } from './gate'

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

function setup(answer = async () => {}) {
  const asked: string[] = []
  const bot = createGate()
  let started = 0
  let closed = 0
  const ahead = createAhead(() => {
    started++
    let shut = false
    return {
      async evaluate(fen: string, depth: number) {
        asked.push(`${depth} ${fen}`)
        await answer()
        if (shut) throw new Error('review cancelled')
        return { cp: 20, best: 'a2a3' }
      },
      close() { shut = true; closed++ },
    } as unknown as Engine
  }, bot)
  return { ahead, bot, asked, counts: () => ({ started, closed }) }
}
const moves = ['e2e4', 'e7e5', 'g1f3', 'b8c6']
const playing = (n = moves.length): GameRecord => ({ ...fromUci(moves.slice(0, n)), result: '*' })

describe('reviewing while a game is played', () => {
  it('looks at each position once, and leaves nothing for the review', async () => {
    const { ahead, asked } = setup()
    const game = playing(0)
    for (const move of playing().moves) {
      game.moves.push(move)
      ahead.follow(game, 12, 16)
      await settle()
    }
    expect(asked.length).toBe(new Set(asked).size)
    ahead.stop()
    let missed = 0
    game.result = '1-0'
    const found = ahead.found({ ...game, moves: game.moves.map((m) => ({ ...m })) }) // as read back from its file
    await analyse(game, { evaluate: async (fen, deeper) => found(fen, deeper ?? 12) ?? (missed++, { cp: 0, best: '' }) }, () => {})
    expect(missed).toBe(0)
  })

  it('forgets the last game when another begins', async () => {
    const { ahead } = setup()
    const first = playing()
    ahead.follow(first, 12, 16)
    await settle()
    const fen = first.moves[3].fenBefore
    expect(ahead.found(first)(fen, 12)).toBeDefined()
    expect(ahead.found(first)(fen, 14)).toBeUndefined()
    ahead.follow(playing(1), 12, 16)
    expect(ahead.found(first)(fen, 12)).toBeUndefined()
  })

  it('starts nothing while the bot thinks', async () => {
    const { ahead, bot, asked } = setup()
    let done = () => {}
    const move = bot.hold(() => new Promise<void>((resolve) => (done = resolve)))
    ahead.follow(playing(), 12, 16)
    await settle()
    expect(asked).toEqual([])
    done()
    await move
    await settle()
    expect(asked.length).toBeGreaterThan(4)
  })

  it('lets the engine go when the game ends, even in the middle of a look', async () => {
    let answer = () => {}
    const { ahead, asked, counts } = setup(() => new Promise<void>((resolve) => (answer = resolve)))
    ahead.follow(playing(), 12, 16)
    await settle()
    ahead.stop()
    answer()
    await settle()
    expect(asked.length).toBe(1)
    expect(counts()).toEqual({ started: 1, closed: 1 })
  })

  it('goes on with the new game when one begins in the middle of a look', async () => {
    const { ahead } = setup(settle as () => Promise<void>)
    ahead.follow(playing(), 12, 16)
    await new Promise((resolve) => setTimeout(resolve, 5))
    const next = playing(2)
    ahead.follow(next, 12, 16)
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(ahead.found(next)(next.moves[1].fenBefore, 12)).toBeDefined()
    expect(ahead.found(playing())(playing().moves[3].fenBefore, 12)).toBeUndefined()
  })

  it('keeps its answers from the review of any other game', async () => {
    const { ahead } = setup()
    const played = playing()
    ahead.follow(played, 12, 16)
    await settle()
    ahead.stop()
    const start = played.moves[0].fenBefore
    const reviewing = ahead.found(played)
    expect(reviewing(start, 12)).toBeDefined()
    expect(ahead.found(fromUci(['e2e4', 'c7c5']))(start, 12)).toBeUndefined()
    ahead.follow(playing(1), 12, 16) // the next game begins while that review runs
    await settle()
    expect(reviewing(start, 12)).toBeUndefined()
  })

  it('makes room for a review, then goes on without another move', async () => {
    const { ahead, asked, counts } = setup(settle as () => Promise<void>)
    const game = playing()
    ahead.follow(game, 12, 16)
    await new Promise((resolve) => setTimeout(resolve, 5))
    let before = 0
    await ahead.aside(async () => {
      await settle()
      before = asked.length
      expect(counts()).toEqual({ started: 1, closed: 1 })
      await settle()
      expect(asked.length).toBe(before)
    })
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(ahead.found(game)(game.moves[3].fenBefore, 12)).toBeDefined()
  })

  it('starts no other look once it is switched off', async () => {
    const { ahead, asked, counts } = setup(settle as () => Promise<void>)
    ahead.follow(playing(), 12, 16)
    await new Promise((resolve) => setTimeout(resolve, 5))
    ahead.stop()
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(asked.length).toBe(1)
    expect(counts()).toEqual({ started: 1, closed: 1 })
  })
})
