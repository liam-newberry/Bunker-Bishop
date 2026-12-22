// Finds the separate games in a PGN file. No DOM.

export interface Found { text: string; title: string; about: string }

const TAG = /^\s*\[(\w+)\s+"((?:\\.|[^"\\])*)"\s*\]/

/** The text of each game. A new one begins where tags follow moves. */
export function splitGames(file: string): string[] {
  const games: string[][] = [[]]
  let moves = false // this game's moves have begun
  let comment = false // inside { }, where a line may look like a tag
  for (const line of file.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (!comment && TAG.test(line)) {
      if (moves) games.push([])
      moves = false
    } else if (!comment && line.startsWith('%')) {
      // An escaped line, which PGN readers skip.
    } else if (line.trim()) {
      moves = true
      for (const char of line) {
        if (comment) comment = char !== '}'
        else if (char === '{') comment = true
        else if (char === ';') break // the rest of the line is a comment
      }
    }
    games[games.length - 1].push(line)
  }
  return games.map((lines) => lines.join('\n')).filter((text) => text.trim())
}

/** What to show about a game before it is read in full. */
export function describe(text: string): Found {
  const tags = new Map<string, string>()
  for (const line of text.split('\n')) {
    const tag = TAG.exec(line)
    if (tag) tags.set(tag[1], tag[2].replace(/\\(.)/g, '$1'))
    else if (line.trim()) break
  }
  /** Unknown parts are written as question marks. */
  const known = (name: string) => (/^[?.\s-]*$/.test(tags.get(name) ?? '') ? '' : tags.get(name)!)
  return {
    text,
    title: `${known('White') || '?'} vs ${known('Black') || '?'}`,
    about: [tags.get('Result'), known('Date').replace(/\.\?\?/g, ''), known('Event'), known('Opening')].filter(Boolean).join('  ·  '),
  }
}
