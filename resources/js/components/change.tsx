import { jt, pct } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * "↑ 12%" against the earlier figure (higher is better for every figure it is used for). `money` shows the change in rupiah
 * instead; `lowerIsBetter` (a cost) turns a rise red: a figure near zero or crossing it makes a percentage meaningless.
 */
export function Change({ now, before, money, lowerIsBetter }: { now: number; before: number; money?: boolean; lowerIsBetter?: boolean }) {
  if (!before && !money) return <span className="text-xs text-muted-foreground">{now ? 'baru' : '–'}</span>
  const diff = now - before
  const tone = (lowerIsBetter ? -diff : diff) > 0 ? 'text-emerald-600' : (lowerIsBetter ? -diff : diff) < 0 ? 'text-red-600' : 'text-muted-foreground'
  return <span className={cn('text-xs font-medium tabular-nums', tone)}>
    {money ? `${diff >= 0 ? '+' : '−'}${jt(Math.abs(diff))}` : `${diff > 0 ? '↑' : diff < 0 ? '↓' : ''} ${pct(Math.abs(diff / before), 0, false)}`}
  </span>
}
