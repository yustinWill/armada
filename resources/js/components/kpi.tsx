import { Link } from '@inertiajs/react'
import { ArrowRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export type Tone = 'good' | 'warn' | 'bad'

// one accent per tone: the bar on the left, a faint wash behind, the icon chip and the note (user, 2026-11-26: dashboards visually appealing)
const TONES: Record<Tone | 'none', { bar: string; wash: string; chip: string; note: string }> = {
  good: { bar: 'bg-emerald-500', wash: 'from-emerald-50 dark:from-emerald-500/10', chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300', note: 'text-emerald-700 dark:text-emerald-400' },
  warn: { bar: 'bg-amber-500', wash: 'from-amber-50 dark:from-amber-500/10', chip: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300', note: 'text-amber-700 dark:text-amber-400' },
  bad: { bar: 'bg-red-500', wash: 'from-red-50 dark:from-red-500/10', chip: 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300', note: 'text-red-600 dark:text-red-400' },
  none: { bar: 'bg-sky-400', wash: 'from-sky-50/70 dark:from-sky-500/5', chip: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300', note: 'text-muted-foreground' },
}

/** The KPI tile of every dashboard: label, a big figure, its note, and an icon; with `href` the whole tile opens where the number comes from. */
export function Kpi({ label, value, note, sub, tone, href, change, icon: Icon }: {
  label: string; value: ReactNode; note?: ReactNode; sub?: ReactNode; tone?: Tone; href?: string; change?: ReactNode; icon?: LucideIcon
}) {
  const t = TONES[tone ?? 'none']
  const tile = (
    <Card size="sm" className={cn('relative h-full overflow-hidden bg-gradient-to-br to-card shadow-xs transition-all', t.wash, href && 'group-hover:-translate-y-0.5 group-hover:shadow-md')}>
      <span className={cn('absolute inset-y-0 left-0 w-1', t.bar)} />
      <CardContent className="flex items-start justify-between gap-3 pl-5">
        <div className="grid min-w-0 gap-1">
          <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</div>
          <div className="flex flex-wrap items-baseline gap-x-2"><span className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{value}</span>{change}</div>
          {note && <p className={cn('text-xs', t.note)}>{note}</p>}
          {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          {Icon && <span className={cn('grid size-9 place-items-center rounded-xl', t.chip)}><Icon className="size-[18px]" /></span>}
          {href && <ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />}
        </div>
      </CardContent>
    </Card>
  )
  return href ? <Link href={href} className="group block h-full">{tile}</Link> : tile
}
