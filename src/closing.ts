// What still has to reach the disk when the app closes.
const jobs = new Set<() => unknown>()

/** Adds something to finish first. Call the returned function when it no longer applies. */
export function onClosing(job: () => unknown) {
  jobs.add(job)
  return () => void jobs.delete(job)
}

/**
 * Runs them all, and once more if any failed. Says whether everything is on disk.
 * A disk that hangs can't keep the app open.
 */
export function finishUp(patience = 3000): Promise<boolean> {
  const all = async () => (await Promise.allSettled([...jobs].map(async (job) => job()))).every((done) => done.status === 'fulfilled')
  return Promise.race([all().then((ok) => ok || all()), new Promise<false>((done) => setTimeout(done, patience, false))])
}
