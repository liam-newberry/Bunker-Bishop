// The list shown after opening a PGN file with several games.
import { describe } from './split'

const PAGE = 100 // rows shown at a time

export function mountPicker(root: HTMLElement, texts: string[], pick: (text: string) => void) {
  const games = texts.map(describe)
  const count = document.createElement('p')
  const search = document.createElement('input')
  search.type = 'search'
  search.className = 'search'
  search.placeholder = 'Search: player, date, event or result'
  search.setAttribute('aria-label', 'Search the games in this file')
  const list = document.createElement('ul')
  const more = document.createElement('button')
  more.textContent = 'Show more'
  let limit = PAGE
  root.append(count, search, list, more)

  function draw() {
    const words = search.value.trim().toLowerCase()
    const shown = games.filter((g) => `${g.title} ${g.about}`.toLowerCase().includes(words))
    count.textContent = words ? `${shown.length} of ${games.length} games in this file` : `${games.length} games in this file. Pick one to review.`
    more.hidden = shown.length <= limit
    list.replaceChildren(
      ...shown.slice(0, limit).map((game) => {
        const button = document.createElement('button')
        button.className = 'open'
        // textContent, never HTML: the words come from a file.
        const part = (tag: string, text: string, className = '') => {
          const node = document.createElement(tag)
          node.textContent = text
          node.className = className
          return node
        }
        const head = part('span', '', 'head')
        head.append(part('b', game.title))
        button.append(head, part('span', game.about, 'meta'))
        button.addEventListener('click', () => pick(game.text))
        const item = document.createElement('li')
        item.append(button)
        return item
      }),
    )
  }
  search.addEventListener('input', () => ((limit = PAGE), draw()))
  more.addEventListener('click', () => ((limit += PAGE), draw()))
  draw()
}
