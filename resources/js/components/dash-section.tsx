import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** A labelled part of a Dasbor (user, 2026-11-03): "Saat ini" (live, whatever the period) or "Periode" (with its picker). */
export function Section({ title, live, note, action, children }: { title: string; live?: boolean; note?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-3">
      {/* a section with a picker keeps it under the top bar while its cards scroll (user, 2026-11-29: don't lose track of the filter); the fill is the page's own shade */}
      <div className={cn('flex flex-wrap items-center justify-between gap-2 border-b pb-2', action && 'sticky top-14 z-30 -mt-2 bg-[color-mix(in_oklch,var(--muted)_40%,var(--background))] pt-2')}>
        <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide uppercase">
          {live && <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-emerald-500" /></span>}
          {title}{note && <span className="text-xs font-normal tracking-normal text-muted-foreground normal-case">{note}</span>}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}
