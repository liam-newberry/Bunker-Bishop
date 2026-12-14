// Builds src/review/book.json from github.com/lichess-org/chess-openings (CC0),
// commit 48a8c0e7. Run: node scripts/build-book.mjs <folder with a.tsv ... e.tsv>
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chessops/chess'
import { makeFen } from 'chessops/fen'
import { parsePgn } from 'chessops/pgn'
import { parseSan } from 'chessops/san'

const book = {} // position -> opening name, or '' for a step on the way to one
for (const file of 'abcde') {
  const rows = readFileSync(`${process.argv[2]}/${file}.tsv`, 'utf8').trim().split('\n').slice(1)
  for (const row of rows) {
    const [, name, pgn] = row.split('\t')
    const pos = Chess.default()
    let key
    for (const { san } of parsePgn(pgn)[0].moves.mainline()) {
      pos.play(parseSan(pos, san))
      key = makeFen(pos.toSetup()).split(' ').slice(0, 4).join(' ')
      book[key] ??= ''
    }
    book[key] = name
  }
}
writeFileSync(new URL('../src/review/book.json', import.meta.url), JSON.stringify(book) + '\n')
console.log(Object.keys(book).length, 'positions')
