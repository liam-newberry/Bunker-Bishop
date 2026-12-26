// Results may only be written once the game itself is on disk. If the app closes in between, the next launch finds
// the finished game and counts it then. The other way round, it could be played on after it was counted.

/**
 * `flush` gets every game onto the disk, or throws. `linking` says that data only ties a game to its file, which
 * doesn't have to wait: a link to a file that never came is simply dropped. After a failure it tries again by itself.
 */
export function afterGames<T>(flush: () => Promise<void>, write: (data: T) => Promise<void>, linking: (data: T) => boolean, again = 5000) {
  let latest: T
  let owed = false // a result is not on disk yet, so nothing goes before the games
  let chain: Promise<void> = Promise.resolve()
  let failed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const attempt = () =>
    (chain = chain.catch(() => {}).then(async () => {
      const [data, due] = [latest, owed]
      clearTimeout(timer)
      try {
        if (due) await flush()
        await write(data)
        failed = false
        if (data === latest) owed = false
      } catch (error) {
        failed = true
        timer = setTimeout(() => attempt().catch(() => {}), again)
        throw error
      }
    }))
  /** Waits for the writing. One that failed is tried again now. */
  const settled = () => (failed ? attempt() : chain)
  return {
    write(data: T) {
      latest = data
      owed ||= !linking(data)
      return attempt()
    },
    /** Waits for data that only ties a game to its file, and throws if it can't be written. Results wait for the games themselves, so it doesn't wait for those. */
    linked: () => (owed ? Promise.resolve() : settled()),
    settled,
  }
}
