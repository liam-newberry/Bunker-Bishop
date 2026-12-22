import { parseFen } from 'chessops/fen'
import { describe, expect, it } from 'vitest'
import { material, takenHtml } from './material'

const board = (fen: string) => parseFen(fen).unwrap().board

describe('material', () => {
  it('lists captures and the lead', () => {
    const b = board('rnb1kbnr/pppp1ppp/8/8/8/8/PPPPPPPP/RNBQKB1R')
    expect(material(b, 'white')).toEqual({ captured: ['pawn', 'queen'], lead: 7 })
    expect(material(b, 'black')).toEqual({ captured: ['knight'], lead: -7 })
  })

  it('does not show a promoted pawn as captured', () => {
    expect(material(board('4k3/8/8/8/8/8/PPPPPPP1/QQ2K3'), 'black').captured).not.toContain('pawn')
  })

  it('counts a promoted queen in the lead', () => {
    expect(material(board('4k3/8/8/8/8/8/8/QQ2K3'), 'white').lead).toBe(18)
  })

  it('shows nothing at all before anything is taken', () => {
    const start = board('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR')
    expect(takenHtml(start, 'white')).toBe('')
    expect(takenHtml(board('rnbqkbnr/pppp1ppp/8/8/8/8/PPPPPPPP/RNBQKBNR'), 'white')).toContain('+1')
  })
})
