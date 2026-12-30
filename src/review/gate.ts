/** Lets others wait while something runs. */
export function createGate() {
  let held = 0
  let release = () => {}
  let free: Promise<void> = Promise.resolve()
  return {
    get held() {
      return held > 0
    },
    async hold<T>(work: () => Promise<T>): Promise<T> {
      if (!held++) free = new Promise((resolve) => (release = resolve))
      try {
        return await work()
      } finally {
        if (!--held) release()
      }
    },
    /** Resolves once nothing holds it. */
    async open() {
      while (held) await free
    },
  }
}
export type Gate = ReturnType<typeof createGate>
