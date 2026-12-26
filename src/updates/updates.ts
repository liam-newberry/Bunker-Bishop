// New versions of the app: when to look for one, and getting it. The updater refuses files without our signature.
import type { Update } from '@tauri-apps/plugin-updater'
import { getPref, setPref } from '../prefs'

type Found = Pick<Update, 'version' | 'body' | 'download' | 'install' | 'close'>

export const looks = () => getPref('update-check') !== 'off'
export const installs = () => looks() && getPref('update-install') === 'on'

/** `look` asks for a newer version. `changed` is called whenever there is something new to show. */
export function createUpdates(look: () => Promise<Found | null>, day: () => number, changed: () => void) {
  let found: Found | undefined
  let loading: Promise<void> | undefined
  let loaded = false
  let part = 0 // of the download, from 0 to 1

  const updates = {
    /** The newer version, if one was found. */
    get found() {
      return found
    },
    get loaded() {
      return loaded
    },
    get part() {
      return part
    },
    /** Asks now. Fails when offline. */
    async check() {
      const next = await look()
      if (next && next.version === found?.version) void next.close().catch(() => {}) // the one here may be downloaded already
      else if (!loading) {
        void found?.close().catch(() => {})
        found = next ?? undefined
        loaded = false
      }
      changed()
      return found
    },
    /** As the app opens. Quiet, so being offline is no problem: it asks again next time. */
    async opened() {
      if (!looks() || getPref('update-day') === String(day())) return
      try {
        if (!(await updates.check())) return setPref('update-day', String(day()))
        await updates.fetchQuietly()
      } catch {
        // Offline, or the download was cut off.
      }
    },
    /** With automatic updates on. A version that was downloaded before but isn't running didn't install, so that one is left to the button. */
    async fetchQuietly() {
      if (found && installs() && getPref('update-tried') !== found.version) await updates.load()
    },
    load() {
      if (!found || loaded) return Promise.resolve()
      const update = found
      let [size, got] = [0, 0]
      part = 0
      return (loading ??= update
        .download(
          (event) => {
            if (event.event === 'Started') size = event.data.contentLength ?? 0
            else if (event.event === 'Progress') got += event.data.chunkLength
            part = size ? got / size : 0
            changed()
          },
          { timeout: 30 * 60_000 },
        )
        .then(() => {
          loaded = true
          setPref('update-tried', update.version)
          changed()
        })
        .finally(() => (loading = undefined)))
    },
    async install() {
      if (!found || !loaded) throw new Error('nothing is downloaded')
      loaded = false // used up, even if it fails
      await found.install()
    },
    /** As the app closes, once everything is saved. */
    async closing() {
      if (loaded && installs()) await updates.install()
    },
  }
  return updates
}
