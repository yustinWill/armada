// Not a page: the Dasbor's truck board (App\Services\Hauling\TruckStatus) on the shared StatusBoard.
import { Fuel, TrendingDown, Truck as TruckIcon, Wrench } from 'lucide-react'
import { StatusBoard, type StatusStyle } from '@/components/status-board'
import { jt, num, pct } from '@/lib/format'
import { cn } from '@/lib/utils'

export type TruckRow = {
  id: number; code: string; plate: string | null; own: boolean; partner: string | null
  status: 'trip' | 'workshop' | 'idle' | 'inactive'; detail: string; since: string | null; idleLong: boolean
  trips: number; profit: number | null; fuelVariance: number
}

export const STATUS: Record<TruckRow['status'], StatusStyle> = {
  trip: { label: 'Jalan', dot: 'bg-sky-500', tile: 'border-sky-300 bg-sky-50 dark:border-sky-500/40 dark:bg-sky-500/10', icon: TruckIcon },
  workshop: { label: 'Di bengkel', dot: 'bg-orange-500', tile: 'border-orange-300 bg-orange-50 dark:border-orange-500/40 dark:bg-orange-500/10', icon: Wrench },
  idle: { label: 'Siap', dot: 'bg-emerald-500', tile: 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-500/40 dark:bg-emerald-500/10', icon: TruckIcon },
  inactive: { label: 'Nonaktif', dot: 'bg-zinc-400', tile: 'border-dashed bg-muted/40 opacity-70', icon: TruckIcon },
}

/** What needs a look first: in the workshop, idle for days, on a trip, ready, switched off. */
const rank = (t: TruckRow) => (t.idleLong ? 1 : { workshop: 0, trip: 2, idle: 3, inactive: 4 }[t.status])

export function TruckStatusBoard({ trucks, tolerance, scope }: { trucks: TruckRow[]; tolerance: number; scope: string }) {
  return (
    <StatusBoard title="Status truk sekarang" statuses={STATUS} idleLabel="Nganggur ≥3 hari"
      description="Jalan = ada surat tugas belum selesai · Di bengkel = work order belum keluar · Siap = bebas."
      tiles={[...trucks].sort((a, b) => rank(a) - rank(b)).map(t => ({
        id: t.id, href: route('hauling.trucks.show', { truck: t.id }), title: t.code, subtitle: `${t.plate ?? '–'} · ${t.own ? 'Milik sendiri' : t.partner ?? 'Mitra'}`,
        status: t.status, detail: t.detail, since: t.since, idleLong: t.idleLong, search: `${t.plate ?? ''} ${t.partner ?? ''}`,
        footer: <>
          <span>{num(t.trips)} rit {scope}</span>
          {t.profit !== null && (
            <span className={cn('inline-flex items-center gap-1', t.profit < 0 && 'font-medium text-red-600')}>
              {t.profit < 0 && <TrendingDown className="size-3.5" />}laba {jt(t.profit)}
            </span>
          )}
          {t.fuelVariance > tolerance && <span className="inline-flex items-center gap-1 font-medium text-red-600"><Fuel className="size-3.5" /> solar {pct(t.fuelVariance)}</span>}
        </>,
      }))} />
  )
}
