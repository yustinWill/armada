import type { route as routeFn } from 'ziggy-js'

declare global {
  const route: typeof routeFn
}

export type Option = { value: number | string; label: string }

export type NavGroup = { group: string; items: { label: string; href: string; legacy: boolean }[] }

/** What every page gets from HandleInertiaRequests. */
export type SharedProps = {
  auth: { user: { id: number; name: string; email: string; is_owner: boolean } | null }
  companies: { code: string; name: string; short: string }[]
  company: { code: string; name: string; short: string } | null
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
