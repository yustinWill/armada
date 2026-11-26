import { Link } from '@inertiajs/react'
import { ArrowRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export type Tone = 'good' | 'warn' | 'bad'

// calm by default (user, 2026-11-26: too colourful): neutral card and icon chip, colour only on the note that needs attention
const NOTE: Record<Tone | 'none', string> = {
  good: 'text-emerald-700 dark:text-emerald-400', warn: 'text-amber-700 dark:text-amber-400', bad: 'text-red-600 dark:text-red-400', none: 'text-muted-foreground',
}

/** The KPI tile of every dashboard: label, a big figure, its note, and an icon; with `href` the whole tile opens where the number comes from. */
export function Kpi({ label, value, note, sub, tone, href, change, icon: Icon }: {
  label: string; value: ReactNode; note?: ReactNode; sub?: ReactNode; tone?: Tone; href?: string; change?: ReactNode; icon?: LucideIcon
}) {
  const tile = (
    <Card size="sm" className={cn('h-full transition-colors', href && 'group-hover:bg-muted/50')}>
      <CardContent className="flex items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</div>
          <div className="flex flex-wrap items-baseline gap-x-2"><span className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{value}</span>{change}</div>
          {note && <p className={cn('text-xs', NOTE[tone ?? 'none'])}>{note}</p>}
          {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          {Icon && <span className="grid size-8 place-items-center rounded-lg bg-muted text-muted-foreground"><Icon className="size-4" /></span>}
          {href && <ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-50" />}
        </div>
      </CardContent>
    </Card>
  )
  return href ? <Link href={href} className="group block h-full">{tile}</Link> : tile
}
