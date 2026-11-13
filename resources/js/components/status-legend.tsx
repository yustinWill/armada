import { Fragment, type ReactNode } from 'react'
import { InfoTip } from '@/components/info-tip'

/** One row of a legend: the badge as the column shows it, and what it means. */
export type LegendItem = readonly [badge: ReactNode, meaning: string]

/** The ⓘ of a status column (user, 2026-11-13: every status column explains its badges): each badge with its meaning. */
export function StatusLegend({ items, label = 'Status' }: { items: readonly LegendItem[]; label?: string }) {
  return (
    <InfoTip label={`Arti ${label.toLowerCase()}`}>
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-2">
        {items.map(([badge, meaning], i) => <Fragment key={i}><dt>{badge}</dt><dd className="text-muted-foreground">{meaning}</dd></Fragment>)}
      </dl>
    </InfoTip>
  )
}

/** A column header with its legend: "Status ⓘ". */
export function LegendHead({ label = 'Status', items }: { label?: string; items: readonly LegendItem[] }) {
  return <span className="inline-flex items-center gap-1.5 normal-case">{label}<StatusLegend items={items} label={label} /></span>
}

/** Umur of a bill (Piutang, Hutang, Pemilik → Piutang): how far it is from its due date. */
export const AGE_LEGEND: LegendItem[] = [
  [<span className="rounded-md px-2 py-0.5 text-xs font-medium bg-muted text-muted-foreground">5 hari lagi</span>, 'Belum jatuh tempo.'],
  [<span className="rounded-md px-2 py-0.5 text-xs font-medium bg-muted text-muted-foreground">jatuh tempo hari ini</span>, 'Harus dibayar hari ini.'],
  [<span className="rounded-md px-2 py-0.5 text-xs font-medium bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300">lewat 10 hari</span>, 'Sudah lewat jatuh tempo dan masih ada sisa.'],
  [<span className="rounded-md px-2 py-0.5 text-xs font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">Lunas</span>, 'Dibayar penuh (tab Lunas atau Semua).'],
]
