const pad = (n: number) => String(n).padStart(2, '0')

export const toDateString = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const today = () => toDateString(new Date())

export interface ParsedBirthday { year?: number; month: number; day: number }

/** Accepts YYYY-MM-DD or --MM-DD (year unknown). */
export function parseBirthday(b?: string): ParsedBirthday | null {
  if (!b) return null
  const m = /^(?:(\d{4})|-)-(\d{2})-(\d{2})$/.exec(b)
  if (!m) return null
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return { year: m[1] ? Number(m[1]) : undefined, month, day }
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

function occurrence(year: number, { month, day }: ParsedBirthday): Date {
  const d = new Date(year, month - 1, day)
  // 29 Feb in a non-leap year rolls over to 1 Mar; celebrate on 28 Feb instead.
  return d.getMonth() !== month - 1 ? new Date(year, month - 1, day - 1) : d
}

export function nextBirthday(b: string | undefined, from = new Date()): { date: Date; daysAway: number; turning?: number } | null {
  const p = parseBirthday(b)
  if (!p) return null
  const start = startOfDay(from)
  let date = occurrence(start.getFullYear(), p)
  if (date < start) date = occurrence(start.getFullYear() + 1, p)
  const daysAway = Math.round((date.getTime() - start.getTime()) / 86_400_000)
  return { date, daysAway, turning: p.year ? date.getFullYear() - p.year : undefined }
}

export function formatBirthday(b?: string): string {
  const p = parseBirthday(b)
  if (!p) return ''
  const d = new Date(2000, p.month - 1, p.day)
  const base = d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })
  return p.year ? `${base} ${p.year}` : base
}

export function ageInDays(from: number, now = Date.now()) {
  return Math.floor((now - from) / 86_400_000)
}

/** Answers older than 12 months are flagged "may be out of date". */
export const isStale = (lastConfirmedAt: number, now = Date.now()) => now - lastConfirmedAt > 365 * 86_400_000

export function ageLabel(ts: number, now = Date.now()): string {
  const d = ageInDays(ts, now)
  if (d < 1) return 'today'
  if (d < 30) return `${d} day${d === 1 ? '' : 's'} ago`
  if (d < 365) {
    const m = Math.floor(d / 30)
    return `${m} month${m === 1 ? '' : 's'} ago`
  }
  const y = Math.floor(d / 365)
  return `${y} year${y === 1 ? '' : 's'} ago`
}
