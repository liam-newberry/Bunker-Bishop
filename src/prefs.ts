// Small settings kept between launches. Storage that fails just means defaults.
const session = new Map<string, string>() // so a change holds even if storage fails

export function getPref(key: string): string | undefined {
  if (session.has(key)) return session.get(key)
  try {
    return globalThis.localStorage?.getItem(key) ?? undefined
  } catch {
    return undefined
  }
}

export function setPref(key: string, value: string) {
  if (session.get(key) === value) return // some are set every second
  session.set(key, value)
  try {
    globalThis.localStorage?.setItem(key, value)
  } catch {
    // The setting still applies until the app closes.
  }
}
