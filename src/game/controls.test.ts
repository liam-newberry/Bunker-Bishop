import { describe, expect, it } from 'vitest'
import { fromPgn, toPgn } from '../pgn/pgn'
import { chosenControl, controlLabel, CUSTOM, CUSTOM_INCREMENTS, CUSTOM_SECONDS, TIME_CONTROLS } from './controls'

describe('time controls', () => {
  it('uses a preset by name, and falls back when a remembered name is gone', () => {
    expect(chosenControl('3+2', 0, 0)).toEqual({ baseMs: 180_000, incrementMs: 2000 })
    expect(chosenControl('7+7', 0, 0)).toBe(TIME_CONTROLS['5+0'])
  })

  it('reads the custom sliders, and stays on them when a number is off the end', () => {
    expect(chosenControl(CUSTOM, 0, 1)).toEqual({ baseMs: 15_000, incrementMs: 1000 })
    expect(chosenControl(CUSTOM, 999, -4)).toEqual({ baseMs: CUSTOM_SECONDS[CUSTOM_SECONDS.length - 1] * 1000, incrementMs: 0 })
    expect(chosenControl(CUSTOM, NaN, NaN).baseMs).toBe(15_000)
  })

  it('names them plainly', () => {
    expect(controlLabel({ baseMs: 45_000, incrementMs: 1000 })).toBe('45 sec + 1')
    expect(controlLabel({ baseMs: 90_000, incrementMs: 0 })).toBe('1.5 min')
    expect(controlLabel(TIME_CONTROLS['No clock'])).toBe('No clock')
  })

  it('survives being saved, whatever was picked', () => {
    for (let s = 0; s < CUSTOM_SECONDS.length; s++)
      for (let i = 0; i < CUSTOM_INCREMENTS.length; i++) {
        const timeControl = chosenControl(CUSTOM, s, i)
        const game = { moves: [], timeControl, white: 'You', black: 'Bot (1500)', result: '*' as const, date: '2026.12.21' }
        expect(fromPgn(toPgn(game)).timeControl).toEqual(timeControl)
      }
  })
})
