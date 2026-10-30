import type { route as routeFn } from 'ziggy-js'

declare global {
  const route: typeof routeFn
}

export type Ability = 'view' | 'entry' | 'kasir' | 'approve' | 'period' | 'payments' | 'masters' | 'reports'

export type Option = { value: number | string; label: string }

export type NavGroup = { group: string; items: { label: string; href: string; legacy: boolean }[] }

/** What every page gets from HandleInertiaRequests. */
export type SharedProps = {
  auth: { user: { id: number; name: string; email: string; is_owner: boolean } | null }
  companies: { code: string; name: string; short: string }[]
  company: { code: string; name: string; short: string } | null
  /** the user's role in this company: Pemilik, Akuntan, Kepala, Admin or Kasir */
  role: string | null
  /** what the role may do here (App\\Support\\Access::ABILITIES) */
  can: Ability[]
  /** the owner dashboards ("Semua") for owner and accountant, once they exist */
  groupUrl: string | null
  canManageUsers: boolean
  nav: NavGroup[]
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
