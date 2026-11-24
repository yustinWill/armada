// Indonesian number formats used on every page: Rp 1.234.567, Rp 648,6 jt, +12%, 24 Sep.
const nf = new Intl.NumberFormat('id-ID')

export const num = (n: number | null | undefined, digits = 0) =>
  n === null || n === undefined ? '–' : new Intl.NumberFormat('id-ID', { maximumFractionDigits: digits }).format(n)
export const rp = (n: number | null | undefined) => (n === null || n === undefined ? '–' : (n < 0 ? '−' : '') + 'Rp ' + nf.format(Math.round(Math.abs(n))))
/** Short rupiah in juta; under 100.000 it would round to "0 jt", so it stays exact. */
export const jt = (n: number) => (Math.abs(n) < 1e5 ? rp(n) : (n < 0 ? '−' : '') + 'Rp ' + num(Math.abs(n) / 1e6, 1) + ' jt')
export const pct = (n: number, digits = 0, signed = true) => (signed && n > 0 ? '+' : '') + num(n * 100, digits) + '%'

let businessTz: string | undefined
/** Set from each page's props (app.tsx): the zone the server's BusinessTime counts business days in. */
export const setBusinessTz = (tz?: string) => { businessTz = tz }
/** Today as YYYY-MM-DD in the business zone (WITA), the day the server files an entry under: a WIB device is still on
 * yesterday from 23:00 to 24:00 WIB. Before any page props (sign-in page), the device's own day. */
export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: businessTz })

// ---- instants: the server sends UTC ISO strings ("2026-11-03T02:26:00Z"); they show in the viewer's own zone, named
// (user, 2026-11-03: the server stays UTC, the screen says which zone it shows)
const pad = (n: number) => String(n).padStart(2, '0')
const asDate = (iso: string) => new Date(iso)
/** The viewer's zone as Indonesians name it: WIB / WITA / WIT, else e.g. GMT+9. */
export const zoneName = (iso?: string) =>
  new Intl.DateTimeFormat('id-ID', { timeZoneName: 'short' }).formatToParts(iso ? asDate(iso) : new Date()).find(p => p.type === 'timeZoneName')?.value ?? ''
/** "15:30" */
export const clock = (iso: string) => { const d = asDate(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
/** "27 Okt 2026 15:30 WITA" (`year: false` drops the year, `zone: false` the zone) */
export const stamp = (iso: string | null | undefined, { year = true, zone = true } = {}) => {
  if (!iso) return '–'
  const d = asDate(iso)
  return `${d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) })} ${clock(iso)}${zone ? ` ${zoneName(iso)}` : ''}`
}
/** "3 jam yang lalu" */
export const ago = (iso: string) => {
  const s = (asDate(iso).getTime() - Date.now()) / 1000
  const [n, unit] = Math.abs(s) < 3600 ? [s / 60, 'minute'] : Math.abs(s) < 86400 ? [s / 3600, 'hour'] : [s / 86400, 'day']
  return new Intl.RelativeTimeFormat('id-ID', { numeric: 'auto' }).format(Math.round(n), unit as Intl.RelativeTimeFormatUnit)
}
/** "Hari ini", "Kemarin" or "Senin, 27 Okt": the viewer's own day */
export const dayLabel = (iso: string) => {
  const d = asDate(iso), t = new Date(), y = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1)
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  return same(d, t) ? 'Hari ini' : same(d, y) ? 'Kemarin' : d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' })
}
/** A server value that is an instant (ISO) shown as a stamp; a plain date string as is. */
export const when = (v: string | null | undefined, opts?: Parameters<typeof stamp>[1]) => (v && /^\d{4}-\d{2}-\d{2}T/.test(v) ? stamp(v, opts) : v ?? '–')
/** An instant as a datetime-local value in the viewer's zone, and back to UTC ISO for the server. */
export const toLocalInput = (iso: string | null | undefined) => { if (!iso) return ''; const d = asDate(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${clock(iso)}` }
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : '')
