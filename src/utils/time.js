// All helpers safely handle null/undefined/invalid date strings instead of
// rendering "NaNd ago" / "Invalid Date" in the UI. They return either a sane
// fallback string ('') or null when the date is unusable.

const DAY_MS = 86_400_000
const CALENDAR_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function parseDate(input) {
  if (input == null || input === '') return null
  if (typeof input === 'number') return Number.isFinite(input) ? input : null
  // Date-only deadlines (from Gmail classifier) are calendar days in the
  // user's locale — not UTC midnight (Date.parse('YYYY-MM-DD') is UTC).
  if (typeof input === 'string' && CALENDAR_DATE_RE.test(input)) {
    const [y, m, d] = input.split('-').map(Number)
    const local = new Date(y, m - 1, d)
    if (
      Number.isNaN(local.getTime())
      || local.getFullYear() !== y
      || local.getMonth() !== m - 1
      || local.getDate() !== d
    ) return null
    return local.getTime()
  }
  const t = Date.parse(input)
  return Number.isFinite(t) ? t : null
}

function startOfLocalDay(ms) {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** Whole calendar days from today (local) until dateStr; negative = past. */
export function daysUntilDeadline(dateStr) {
  const t = parseDate(dateStr)
  if (t == null) return null
  return Math.round((startOfLocalDay(t) - startOfLocalDay(Date.now())) / DAY_MS)
}

export function relativeTime(dateStr) {
  const t = parseDate(dateStr)
  if (t == null) return ''
  const diffDays = Math.floor((Date.now() - t) / DAY_MS)
  // Future dates: render forward-looking copy so scheduled interviews / OA
  // windows aren't misleadingly displayed as "Today" / "Yesterday".
  if (diffDays < 0) {
    const ahead = -diffDays
    if (ahead === 0) return 'Today'
    if (ahead === 1) return 'Tomorrow'
    if (ahead < 7) return `in ${ahead}d`
    if (ahead < 30) return `in ${Math.floor(ahead / 7)}w`
    if (ahead < 365) return `in ${Math.floor(ahead / 30)}mo`
    return `in ${Math.floor(ahead / 365)}y`
  }
  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays}d ago`
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`
  if (diffDays < 365) return `${Math.floor(diffDays / 30)}mo ago`
  return `${Math.floor(diffDays / 365)}y ago`
}

export function deadlineCountdown(dateStr) {
  const days = daysUntilDeadline(dateStr)
  if (days == null) return null
  if (days < 0) return { label: 'Expired', urgent: true }
  if (days === 0) return { label: 'Due today', urgent: true }
  if (days <= 3) return { label: `${days}d left`, urgent: true }
  if (days <= 14) return { label: `${days}d left`, urgent: false }
  return null
}

export function formatDate(dateStr) {
  const t = parseDate(dateStr)
  if (t == null) return ''
  return new Date(t).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatDateTime(isoStr) {
  const t = parseDate(isoStr)
  if (t == null) return ''
  return new Date(t).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
