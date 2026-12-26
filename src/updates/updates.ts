// New versions of the app: when to look for one, and getting it. The updater refuses files without our signature.
import type { Update } from '@tauri-apps/plugin-updater'
import { getPref, setPref } from '../prefs'

type Found = Pick<Update, 'version' | 'body' | 'rawJson' | 'download' | 'install' | 'close'>

/** The only place updates are downloaded from. */
const OURS = 'https://github.com/liam-newberry/Bunker-Bishop/releases/download/'
const ours = ({ rawJson }: Found) => {
  const files = Object.values((rawJson.platforms ?? {}) as Record<string, { url?: string }>)
  return !!files.length && files.every(({ url }) => !!url && URL.canParse(url) && new URL(url).href.startsWith(OURS))
}

export const looks = () => getPref('update-check') !== 'off'
export const installs = () => looks() && getPref('update-install') === 'on'

/** `look` asks for a newer version, for at most so many milliseconds. `changed` is called whenever there is something new to show. */
export function createUpdates(look: (patience: number) => Promise<Found | null>, day: () => number, changed: () => void) {
  let found: Found | undefined
  let loading: Promise<void> | undefined // of `found`
  let installing: Promise<void> | undefined
  let loaded = false
  let part = 0 // of the download, from 0 to 1
  const drop = (update: Found) => void update.close().catch(() => {})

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
      const next = await look(20_000)
      if (next && !ours(next)) {
        drop(next)
        throw new Error('the update is not from our own page')
      }
      if (next && next.version === found?.version) drop(next) // the one here may be downloaded already
      else {
        // Taken back, or replaced. One still downloading is dropped when that ends.
        if (found && !loading) drop(found)
        found = next ?? undefined
        loading = undefined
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
      if (loading) return loading
      const mine: Promise<void> = update
        .download(
          (event) => {
            if (update !== found) return
            if (event.event === 'Started') size = event.data.contentLength ?? 0
            else if (event.event === 'Progress') got += event.data.chunkLength
            part = size ? got / size : 0
            changed()
          },
          { timeout: 30 * 60_000 },
        )
        .then(() => {
          if (update !== found) return drop(update)
          loaded = true
          setPref('update-tried', update.version)
          changed()
        })
        .finally(() => loading === mine && (loading = undefined))
      return (loading = mine)
    },
    async install() {
      if (!found || !loaded) throw new Error('nothing is downloaded')
      loaded = false // used up, even if it fails
      await (installing = found.install().finally(() => (installing = undefined)))
    },
    /** As the app closes. One being installed is always finished: stopping halfway could break the app. */
    async closing(saved: boolean) {
      await installing?.catch(() => {})
      if (!saved || !found || !loaded || !installs()) return
      // It may have been taken back since. Offline, that can't be known.
      const now = await look(3000).catch(() => undefined)
      if (now === undefined || now?.version === found.version) await updates.install()
    },
  }
  return updates
}
