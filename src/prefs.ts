// Small settings kept between launches. Storage that fails just means defaults.
export function getPref(key: string): string | undefined {
  try {
    return globalThis.localStorage?.getItem(key) ?? undefined
  } catch {
    return undefined
  }
}

export function setPref(key: string, value: string) {
  try {
    globalThis.localStorage?.setItem(key, value)
  } catch {
    // The setting still applies until the app closes.
  }
}
