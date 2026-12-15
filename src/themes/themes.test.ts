import { expect, it } from 'vitest'
import { ACCENTS, BOARDS, pieceSvg, themeCss } from './themes'

const luminance = (hex: string) =>
  [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

it('keeps button text readable on every accent', () => {
  for (const a of ACCENTS) expect(contrast(a.color, a.text), a.name).toBeGreaterThanOrEqual(4.5)
})

it('has a rule for every board and a picture for every piece', () => {
  const css = themeCss()
  for (const b of BOARDS) expect(css).toContain(`data-board='${b.name}'`)
  for (const set of ['Rounded', 'Sharp'])
    for (const role of ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'])
      expect(pieceSvg(set, role, 'black')).not.toMatch(/FILL|LINE|DETAIL|<script|href=/)
})
