// Asks which piece a pawn becomes, wherever a board lets you move freely.
import 'chessground/assets/chessground.cburnett.css'
import './game/game.css'

/** The letter for the move, or nothing if you changed your mind. */
export async function askPromotion(color: 'white' | 'black'): Promise<string | undefined> {
  const box = document.createElement('dialog')
  box.innerHTML = `<form method="dialog" class="cg-wrap promote">${[['q', 'queen'], ['r', 'rook'], ['b', 'bishop'], ['n', 'knight']]
    .map(([value, role]) => `<button value="${value}" aria-label="${role}"><piece class="${role} ${color}"></piece></button>`)
    .join('')}</form>`
  document.body.append(box)
  box.showModal()
  await new Promise((done) => box.addEventListener('close', done, { once: true }))
  box.remove()
  return box.returnValue || undefined
}
