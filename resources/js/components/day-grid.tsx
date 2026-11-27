import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const WEEK = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
const dateAt = (date: string, by: number) => { const d = new Date(`${date}T00:00`); d.setDate(d.getDate() + by); return d.getDate() }

/** The look of one day in a calendar: a rounded tile with its date in the corner, whatever it shows centred. */
export const DAY_CELL = 'relative flex min-h-14 flex-col items-center justify-center rounded-lg text-xs transition-shadow'

/** The date in a tile's corner. */
export const DayNo = ({ date }: { date: string }) => <span className="absolute top-1 left-1.5 text-[10px] leading-none tabular-nums opacity-70">{Number(date.slice(8))}</span>

/**
 * Days as a calendar, weeks Monday to Sunday (user, 2026-11-27: the same look as the fleet calendar on Ringkasan): the dates before and
 * after the span that complete its weeks are faint date-only tiles, so there are no blank cells. `cell` draws one day with DAY_CELL.
 * `days` must be consecutive dates ("YYYY-MM-DD").
 */
export function DayGrid<T extends { date: string }>({ days, cell, className }: { days: T[]; cell: (day: T) => ReactNode; className?: string }) {
  if (!days.length) return null
  const lead = (new Date(`${days[0].date}T00:00`).getDay() + 6) % 7
  const trail = (7 - ((lead + days.length) % 7)) % 7
  const around = (date: string, by: number, key: string) => (
    <div key={key} className="relative min-h-14 rounded-lg bg-muted/30 text-muted-foreground/50"><span className="absolute top-1 left-1.5 text-[10px] leading-none tabular-nums">{dateAt(date, by)}</span></div>
  )
  return (
    <div className={cn('mx-auto grid max-w-lg grid-cols-7 gap-1.5', className)}>
      {WEEK.map(w => <div key={w} className="pb-0.5 text-center text-[11px] font-medium text-muted-foreground">{w}</div>)}
      {Array.from({ length: lead }, (_, i) => around(days[0].date, i - lead, `lead-${i}`))}
      {days.map(cell)}
      {Array.from({ length: trail }, (_, i) => around(days[days.length - 1].date, i + 1, `trail-${i}`))}
    </div>
  )
}
