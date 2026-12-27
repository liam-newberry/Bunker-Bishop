import { search, type Item } from './search'
import './search.css'

/** The search box over the window. It opens at once, without moving, since it is used all the time. */
export function showSearch(items: Item[]) {
  if (document.querySelector('dialog[open]')) return
  const box = document.createElement('dialog')
  box.className = 'search'
  box.innerHTML = `
    <input type="text" placeholder="Search screens, bots, openings, lessons…" aria-label="Search" role="combobox" aria-expanded="true" aria-controls="found" autocomplete="off" autocapitalize="off" spellcheck="false" />
    <ul id="found" role="listbox" aria-label="Results"></ul>
    <p role="status"></p>`
  const input = box.querySelector('input')!
  const list = box.querySelector('ul')!
  let shown: Item[] = []
  let at = 0

  function pick(to: number) {
    at = to
    ;[...list.children].forEach((row, i) => row.setAttribute('aria-selected', String(i === at)))
    const row = list.children[at]
    row?.scrollIntoView({ block: 'nearest' })
    if (row) input.setAttribute('aria-activedescendant', row.id)
    else input.removeAttribute('aria-activedescendant')
  }
  function draw() {
    shown = search(items, input.value)
    list.replaceChildren(
      ...shown.map((item, i) => {
        const row = Object.assign(document.createElement('li'), { id: `found-${i}` })
        row.setAttribute('role', 'option')
        row.append(item.title, Object.assign(document.createElement('small'), { textContent: item.kind }))
        row.addEventListener('mousemove', () => i !== at && pick(i))
        row.addEventListener('click', () => go(item))
        return row
      }),
    )
    box.querySelector('p')!.textContent = shown.length ? '' : 'Nothing found.'
    pick(0)
  }
  function go(item?: Item) {
    if (!item) return
    box.close()
    box.remove() // now, as what it opens may be a dialog too
    item.run()
  }
  input.addEventListener('input', draw)
  box.addEventListener('keydown', (event) => {
    if (event.isComposing) return
    if (event.key === 'ArrowDown') pick((at + 1) % Math.max(1, shown.length))
    else if (event.key === 'ArrowUp') pick((at || shown.length || 1) - 1)
    else if (event.key === 'Enter') go(shown[at])
    else return
    event.preventDefault()
  })
  box.addEventListener('click', (event) => event.target === box && box.close()) // beside it
  box.addEventListener('close', () => box.remove())
  draw()
  document.body.append(box)
  box.showModal()
}
