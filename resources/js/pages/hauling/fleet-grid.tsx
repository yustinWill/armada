import { Link } from '@inertiajs/react'
import type { CSSProperties } from 'react'
import { jt, pct } from '@/lib/format'
import { cn } from '@/lib/utils'
import { DayBar, type FleetRow } from '../owner/visuals'

type Cell = { date: string; status: 'trip' | 'workshop' | 'idle' | 'future'; trips: number; job: string | null }
export type GridRow = FleetRow & { occupancy: number; cells: Cell[] }

const label = (c: Cell) => (c.status === 'trip' ? `${c.trips} rit` : c.status === 'workshop' ? `bengkel ${c.job}` : c.status === 'idle' ? 'nganggur' : 'belum lewat')

/** Truck × day: a cell per day coloured as on the truck page (the number = rit), then okupansi and laba round zero. */
export function FleetGrid({ rows, query }: { rows: GridRow[]; query: Record<string, unknown> }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Belum ada truk di rentang ini.</p>
  const dates = rows[0].cells
  const most = Math.max(1, ...rows.map(r => Math.abs(r.profit)))
  const top = Math.max(1, ...rows.flatMap(r => r.cells.map(c => c.trips)))
  // on a phone okupansi and laba sit under the name, which stays in view while the days scroll
  const columns = { '--days': Math.max(1, dates.length), '--day': dates.length ? '1.1rem' : '8rem' } as CSSProperties
  const line = 'grid gap-x-0.5 grid-cols-[6.5rem_repeat(var(--days),minmax(var(--day),1fr))] sm:grid-cols-[5rem_repeat(var(--days),minmax(var(--day),1fr))_3.25rem_minmax(6rem,9rem)_5.5rem]'
  const name = 'sticky left-0 z-10 truncate bg-card pr-2 font-medium'
  return (
    <div className="overflow-x-auto text-sm">
      <div className="grid min-w-fit gap-y-0.5">
        <div className={cn(line, 'items-end pb-1 text-xs text-muted-foreground')} style={columns}>
          <span className={name}>Truk</span>
          {dates.length ? dates.map(d => <span key={d.date} className="text-center text-[10px] tabular-nums">{Number(d.date.slice(8))}</span>) : <span>Hari</span>}
          <span className="text-right max-sm:hidden">Okup.</span><span className="text-center max-sm:hidden">Rugi · untung</span><span className="text-right max-sm:hidden">Laba</span>
        </div>
        {rows.map(r => (
          <Link key={r.truck_id} href={route('hauling.trucks.show', { truck: r.truck_id, ...query })} className={cn(line, 'group items-center rounded-md hover:bg-muted/60')} style={columns}>
            <span className={cn(name, 'group-hover:underline')} title={r.partner ?? 'Milik sendiri'}>{r.truck}
              <span className="block text-[11px] font-normal tabular-nums sm:hidden"><span className={cn(r.occupancy < 0.3 ? 'text-red-600' : 'text-muted-foreground')}>{pct(r.occupancy, 0, false)}</span> · <span className={cn(r.profit < 0 && 'text-red-600')}>{jt(r.profit)}</span></span>
            </span>
            {r.cells.length ? r.cells.map(c => (
              <span key={c.date} title={`${r.truck} · ${Number(c.date.slice(8))}/${Number(c.date.slice(5, 7))}: ${label(c)}`}
                className={cn('flex h-6 items-center justify-center rounded-sm text-[10px] font-medium tabular-nums',
                  c.status === 'workshop' && 'bg-orange-500 text-white', c.status === 'idle' && 'bg-muted', c.status === 'future' && 'border border-dashed')}
                style={c.status === 'trip' ? { backgroundColor: `color-mix(in oklch, var(--color-sky-500) ${30 + 60 * (c.trips / top)}%, transparent)` } : undefined}>
                {c.status === 'trip' ? c.trips : c.status === 'workshop' ? 'B' : ''}
              </span>
            )) : <DayBar days={r.days} />}
            <span className={cn('text-right tabular-nums max-sm:hidden', r.occupancy < 0.3 && 'text-red-600')}>{pct(r.occupancy, 0, false)}</span>
            <span className="relative mx-2 h-3.5 max-sm:hidden">
              <span className="absolute inset-y-0 left-1/2 w-px bg-border" />
              <span className={cn('absolute inset-y-0 rounded-sm', r.profit < 0 ? 'right-1/2 bg-red-500' : 'left-1/2 bg-emerald-500')} style={{ width: `${(Math.abs(r.profit) / most) * 50}%` }} />
            </span>
            <span className={cn('text-right tabular-nums max-sm:hidden', r.profit < 0 && 'text-red-600')}>{jt(r.profit)}</span>
          </Link>
        ))}
        <div className="flex flex-wrap gap-3 pt-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-sky-500" /> Jalan{dates.length > 0 && ' (angka = rit)'}</span>
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-orange-500" /> Bengkel</span>
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm border bg-muted" /> Nganggur</span>
        </div>
      </div>
    </div>
  )
}
