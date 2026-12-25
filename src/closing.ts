// What still has to reach the disk when the app closes.
const jobs = new Set<() => unknown>()

/** Adds something to finish first. Call the returned function when it no longer applies. */
export function onClosing(job: () => unknown) {
  jobs.add(job)
  return () => void jobs.delete(job)
}

/** Runs them all. A disk that hangs can't keep the app open. */
export const finishUp = (patience = 3000) =>
  Promise.race([Promise.allSettled([...jobs].map(async (job) => job())), new Promise((done) => setTimeout(done, patience))])
