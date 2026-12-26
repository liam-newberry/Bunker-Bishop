// What still has to reach the disk when the app closes.
const jobs = new Set<() => unknown>()

/** Adds something to finish first. Call the returned function when it no longer applies. */
export function onClosing(job: () => unknown) {
  jobs.add(job)
  return () => void jobs.delete(job)
}

let last: ((saved: boolean) => Promise<unknown>) | undefined

/** One more thing, just before the app ends. It is told whether everything was saved. */
export const onClosed = (job: (saved: boolean) => Promise<unknown>) => void (last = job)

let leaving: Promise<void> | undefined

/** Saves, does the last thing, then ends the app. If something can't be saved, you decide. Asked twice, it is still done once. */
export const leave = (end: () => unknown, decide = notSaved) => (leaving ??= goodbye(end, decide).finally(() => (leaving = undefined)))

async function goodbye(end: () => unknown, decide: () => Promise<string>) {
  let saved = await finishUp()
  while (!saved) {
    const answer = await decide()
    if (answer === 'leave') break
    if (answer !== 'again') return
    saved = await finishUp()
  }
  // No time limit on the last one: it replaces the app, and must not be cut off halfway.
  await last?.(saved).catch(() => {})
  await end()
}

function notSaved() {
  const box = document.createElement('dialog')
  box.innerHTML = `
    <h2>Not everything is saved</h2>
    <p>Your latest progress could not be saved. This device may be full.</p>
    <form method="dialog"><button class="primary" value="again">Try again</button> <button value="">Stay</button> <button value="leave">Close anyway</button></form>`
  document.body.append(box)
  box.showModal()
  return new Promise<string>((done) =>
    box.addEventListener('close', () => {
      box.remove()
      done(box.returnValue)
    }),
  )
}

/**
 * Runs them all, and once more if any failed. Says whether everything is on disk.
 * A disk that hangs can't keep the app open.
 */
export function finishUp(patience = 3000): Promise<boolean> {
  const all = async () => (await Promise.allSettled([...jobs].map(async (job) => job()))).every((done) => done.status === 'fulfilled')
  return Promise.race([all().then((ok) => ok || all()), new Promise<false>((done) => setTimeout(done, patience, false))])
}
