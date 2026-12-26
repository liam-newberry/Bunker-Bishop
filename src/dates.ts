// How a saved day is shown. No DOM.
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

/** "2026.11.19" as "Nov 19", with the year if it isn't this one. A day that isn't fully known keeps what is known. */
export function shortDate(saved: string, year = new Date().getFullYear()) {
  const [, y, m, d] = /^(\d{4})\.(\d\d)\.(\d\d)$/.exec(saved) ?? []
  const at = new Date(`${y}-${m}-${d}T00:00:00Z`)
  if (Number.isNaN(at.getTime())) return saved.replace(/\.?\?+/g, '')
  return day.format(at) + (Number(y) === year ? '' : `, ${y}`)
}
