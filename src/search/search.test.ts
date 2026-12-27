import { describe, expect, it } from 'vitest'
import { search, type Item } from './search'

const item = (title: string, kind: string, words?: string, first?: boolean): Item => ({ title, kind, words, first, run: () => {} })
const items = [
  item('Forks', 'Lesson'),
  item('Caro-Kann Defense', 'Opening'),
  item('Settings', 'Screen', 'colors dark light', true),
  item('Queen', 'Endgame'),
  item("Queen's Gambit", 'Opening'),
  item('Play', 'Screen', undefined, true),
]
const found = (text: string) => search(items, text).map((i) => i.title)

describe('search', () => {
  it('starts with the usual places', () => expect(found(' ')).toEqual(['Settings', 'Play']))
  it('finds the start of any word, in any order', () => {
    expect(found('kann')).toEqual(['Caro-Kann Defense'])
    expect(found('def car')).toEqual(['Caro-Kann Defense'])
    expect(found('orks')).toEqual([])
  })
  it('reads past apostrophes, hyphens and capitals', () => {
    expect(found('QUEENS')).toEqual(["Queen's Gambit"])
    expect(found('caro-k')).toEqual(['Caro-Kann Defense'])
  })
  it('puts an exact name first', () => expect(found('queen')).toEqual(['Queen', "Queen's Gambit"]))
  it('knows other words and kinds', () => {
    expect(found('dark')).toEqual(['Settings'])
    expect(found('opening')).toEqual(['Caro-Kann Defense', "Queen's Gambit"])
  })
  it('finds nothing for signs alone', () => expect(found('??')).toEqual([]))
})
