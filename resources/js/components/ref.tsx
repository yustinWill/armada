import { Link, usePage } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * A key point on a detail page (a truck, a driver, an item, a party) opens its own detail: the standard (user, 2026-11-26).
 * `href` null = nothing to open, so plain text.
 */
export function Ref({ href, children, className }: { href: string | null | undefined; children: ReactNode; className?: string }) {
  return href ? <Link href={href} className={cn('font-medium text-primary hover:underline', className)}>{children}</Link> : <>{children}</>
}

/** Whether the signed-in user may open this company's pages: link into another company only then (the server would 404 it). */
export function useOpens() {
  const { companies } = usePage<{ companies: { code: string }[] }>().props
  return (code: string) => companies.some(c => c.code === code)
}
