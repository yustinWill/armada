import { Link } from '@inertiajs/react'
import { ArrowRight, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'

export type Issue = { title: string; count: ReactNode; note?: ReactNode; href: string }

/**
 * "Perlu dibereskan" (user, 2026-11-26): data that makes a number wrong, as one slim strip at the top of the page where it is
 * fixed. Only what needs fixing is listed, each opening where to fix it, and nothing shows when the data is clean.
 */
export function NeedsAttention({ issues }: { issues: Issue[] }) {
  if (!issues.length) return null
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-card p-2 ring-1 ring-foreground/10">
      <div className="flex items-center gap-2 px-2 text-sm font-medium"><TriangleAlert className="size-4 shrink-0 text-amber-600" /> Perlu dibereskan</div>
      {issues.map(i => (
        <Link key={i.title} href={i.href} className="group flex min-w-0 flex-1 basis-72 items-center gap-3 rounded-lg px-3 py-1.5 transition-colors hover:bg-muted/60">
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{i.title}</span>
            {i.note && <span className="block truncate text-xs text-muted-foreground">{i.note}</span>}
          </span>
          <span className="ml-auto shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 tabular-nums dark:bg-amber-500/20 dark:text-amber-300">{i.count}</span>
          <ArrowRight className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-80" />
        </Link>
      ))}
    </div>
  )
}
