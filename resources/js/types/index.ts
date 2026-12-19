import type { route as routeFn } from 'ziggy-js'

declare global {
  const route: typeof routeFn
}

export type Ability = 'view' | 'entry' | 'kasir' | 'approve' | 'period' | 'payments' | 'masters' | 'reports' | 'lock'

/** A picker option; `inactive` (a contact who has left) is hidden unless already picked (components/pick.tsx). */
export type Option = { value: number | string; label: string; inactive?: boolean }

/** What a picker lists: active options, plus any inactive one already picked, marked as such. */
export const listed = <T extends Option>(options: T[], picked: (o: T) => boolean): T[] =>
  options.filter(o => !o.inactive || picked(o)).map(o => (o.inactive ? { ...o, label: `${o.label} · nonaktif` } : o))

export type NavGroup = { group: string; items: { label: string; href: string }[] }

/** What every page gets from HandleInertiaRequests. */
export type SharedProps = {
  auth: { user: { id: number; name: string; email: string; is_owner: boolean } | null }
  /** when the page's data was read on the server, e.g. "3 Nov 2026 10:25 WIB" */
  fetchedAt: string
  /** the zone business days (a document's day, the current period) are counted in, e.g. "WITA" */
  businessZone: string
  /** that zone by name, e.g. "Asia/Makassar" */
  businessTz: string
  /** kind: Hauling / Bengkel / Kantin, for grouping; role: the user's role there */
  companies: { code: string; name: string; short: string; kind: string; role: string }[]
  company: { code: string; name: string; short: string; kind: string } | null
  /** the user's role in this company: Pemilik, Akuntan, Kepala, Admin or Kasir */
  role: string | null
  /** what the role may do here (App\\Support\\Access::ABILITIES) */
  can: Ability[]
  /** the owner dashboards ("Semua") for owner and accountant, once they exist */
  groupUrl: string | null
  canManageUsers: boolean
  /** while sign-in is off (DEV_LOGIN): every user, for the account menu's toggle */
  devUsers: { id: number; name: string; role: string }[] | null
  nav: NavGroup[]
  /** ended, unlocked periods past the grace days: only on the Dasbor and Periode page, for who handles periods */
  overdueClose: { periods: string[]; until: string; untilLabel: string; open: number } | null
  flash: { success: string | null; error: string | null }
}

export type Paginated<T> = {
  data: T[]
  current_page: number
  last_page: number
  per_page: number
  total: number
  from: number | null
  to: number | null
}
