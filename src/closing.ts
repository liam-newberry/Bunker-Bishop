// What still has to reach the disk when the app closes.
const jobs = new Set<() => unknown>()

/** Adds something to finish first. Call the returned function when it no longer applies. */
export function onClosing(job: () => unknown) {
  jobs.add(job)
  return () => void jobs.delete(job)
}

let last: (() => Promise<unknown>) | undefined

/** One more thing, for when all of that is done. */
export const onClosed = (job: () => Promise<unknown>) => void (last = job)

let closing: Promise<void> | undefined

/** Everything there is to do before the window goes. Asked twice, it is still done once. */
export function closeDown() {
  // No time limit on the last one: it replaces the app, and must not be cut off halfway.
  return (closing ??= finishUp()
    .then(async (saved) => void (saved && (await last?.())))
    .catch(() => {})
    .finally(() => (closing = undefined)))
}

/**
 * Runs them all, and once more if any failed. Says whether everything is on disk.
 * A disk that hangs can't keep the app open.
 */
export function finishUp(patience = 3000): Promise<boolean> {
  const all = async () => (await Promise.allSettled([...jobs].map(async (job) => job()))).every((done) => done.status === 'fulfilled')
  return Promise.race([all().then((ok) => ok || all()), new Promise<false>((done) => setTimeout(done, patience, false))])
}
