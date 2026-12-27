// Quick search: which things match what was typed. No DOM.
export interface Item {
  title: string
  /** What kind of thing it is, shown on the right. */
  kind: string
  /** Other words people might type for it. */
  words?: string
  /** Shown before anything is typed. */
  first?: boolean
  run: () => void
}

const MOST = 9
const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[^a-z0-9\s-]/g, '').replaceAll('-', ' ')
const split = (text: string) => plain(text).split(/\s+/).filter(Boolean)

/** Every word typed has to begin a word of the item. Lower is better; undefined is no match. */
function rank(item: Item, typed: string[]): number | undefined {
  const title = split(item.title)
  const all = [...title, ...split(`${item.kind} ${item.words ?? ''}`)]
  if (!typed.every((t) => all.some((word) => word.startsWith(t)))) return
  if (title.join(' ').startsWith(typed.join(' '))) return title.length === typed.length ? 0 : 1
  return typed.every((t) => title.some((word) => word.startsWith(t))) ? 2 : 3
}

export function search(items: Item[], text: string): Item[] {
  const typed = split(text)
  if (!text.trim()) return items.filter((i) => i.first)
  if (!typed.length) return []
  return items
    .flatMap((item) => ((r) => (r === undefined ? [] : [{ item, r }]))(rank(item, typed)))
    .sort((a, b) => a.r - b.r) // equal ones keep their order
    .slice(0, MOST)
    .map(({ item }) => item)
}
