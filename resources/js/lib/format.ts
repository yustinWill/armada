// Indonesian number formats used on every page: Rp 1.234.567, Rp 648,6 jt, +12%, 24 Sep.
const nf = new Intl.NumberFormat('id-ID')

export const num = (n: number | null | undefined, digits = 0) =>
  n === null || n === undefined ? '–' : new Intl.NumberFormat('id-ID', { maximumFractionDigits: digits }).format(n)
export const rp = (n: number | null | undefined) => (n === null || n === undefined ? '–' : (n < 0 ? '−' : '') + 'Rp ' + nf.format(Math.round(Math.abs(n))))
export const jt = (n: number) => (n < 0 ? '−' : '') + 'Rp ' + num(Math.abs(n) / 1e6, 1) + ' jt'
export const pct = (n: number, digits = 0, signed = true) => (signed && n > 0 ? '+' : '') + num(n * 100, digits) + '%'

/** Today as YYYY-MM-DD in the user's own time zone (toISOString would give UTC: still yesterday early morning in Jakarta). */
export const today = () => new Date().toLocaleDateString('sv-SE')
