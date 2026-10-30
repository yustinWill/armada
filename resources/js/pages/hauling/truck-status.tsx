// Not a page: the Dasbor's truck board. Each truck as a tile coloured by what it is doing now (App\Services\Hauling\TruckStatus).
import { AlertTriangle, Fuel, TrendingDown, Truck as TruckIcon, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { jt, num, pct } from '@/lib/format'
import { cn } from '@/lib/utils'

export type TruckRow = {
  id: number; code: string; plate: string | null; own: boolean; partner: string | null
  status: Status; detail: string; since: string | null; idleLong: boolean
  trips: number; profit: number | null; fuelVariance: number
}
type Status = 'trip' | 'workshop' | 'idle' | 'inactive'

const STATUS: Record<Status, { label: string; dot: string; tile: string; icon: typeof TruckIcon }> = {
  trip: { label: 'Jalan', dot: 'bg-sky-500', tile: 'border-sky-300 bg-sky-50 dark:border-sky-500/40 dark:bg-sky-500/10', icon: TruckIcon },
  workshop: { label: 'Di bengkel', dot: 'bg-orange-500', tile: 'border-orange-300 bg-orange-50 dark:border-orange-500/40 dark:bg-orange-500/10', icon: Wrench },
  idle: { label: 'Siap', dot: 'bg-emerald-500', tile: 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-500/40 dark:bg-emerald-500/10', icon: TruckIcon },
  inactive: { label: 'Nonaktif', dot: 'bg-zinc-400', tile: 'border-dashed bg-muted/40 opacity-70', icon: TruckIcon },
}

export function TruckStatusBoard({ trucks, tolerance }: { trucks: TruckRow[]; tolerance: number }) {
  const [only, setOnly] = useState<Status | 'idleLong' | null>(null)
  const count = (s: Status) => trucks.filter(t => t.status === s).length
  const idleLong = trucks.filter(t => t.idleLong).length
  const shown = trucks.filter(t => !only || (only === 'idleLong' ? t.idleLong : t.status === only))
  const chip = (key: Status | 'idleLong', label: string, n: number, dot: string) => (
    <button key={key} type="button" aria-pressed={only === key} onClick={() => setOnly(only === key ? null : key)}
      className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm transition-colors', only === key ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted')}>
      <span className={cn('size-2.5 rounded-full', dot)} /> {label} <b className="tabular-nums">{n}</b>
    </button>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Status truk sekarang</CardTitle>
        <CardDescription>Jalan = ada surat tugas belum selesai · Di bengkel = work order belum keluar · Siap = bebas. Klik status untuk menyaring.</CardDescription>
        <div className="flex flex-wrap gap-2 pt-1">
          {(Object.keys(STATUS) as Status[]).map(s => chip(s, STATUS[s].label, count(s), STATUS[s].dot))}
          {idleLong > 0 && chip('idleLong', 'Nganggur ≥3 hari', idleLong, 'bg-amber-500')}
        </div>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {shown.map(t => {
          const s = STATUS[t.status]
          const fuelOver = t.fuelVariance > tolerance
          return (
            <div key={t.id} className={cn('grid gap-2 rounded-lg border p-3', t.idleLong ? 'border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10' : s.tile)}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{t.code}</div>
                  <div className="text-xs text-muted-foreground">{t.plate ?? '–'} · {t.own ? 'Milik sendiri' : t.partner ?? 'Mitra'}</div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-background/80 px-2 py-0.5 text-xs font-medium">
                  <s.icon className="size-3.5" /> {s.label}
                </span>
              </div>
              <div className="min-h-8 text-xs">
                <div className="line-clamp-2">{t.detail}</div>
                {t.since && <div className="text-muted-foreground">sejak {t.since}</div>}
                {t.idleLong && <div className="mt-0.5 flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400"><AlertTriangle className="size-3.5" /> nganggur</div>}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-current/10 pt-2 text-xs text-muted-foreground">
                <span>{num(t.trips)} rit periode ini</span>
                {t.profit !== null && (
                  <span className={cn('inline-flex items-center gap-1', t.profit < 0 && 'font-medium text-red-600')}>
                    {t.profit < 0 && <TrendingDown className="size-3.5" />}laba {jt(t.profit)}
                  </span>
                )}
                {fuelOver && <span className="inline-flex items-center gap-1 font-medium text-red-600"><Fuel className="size-3.5" /> solar {pct(t.fuelVariance)}</span>}
              </div>
            </div>
          )
        })}
        {shown.length === 0 && <p className="col-span-full py-6 text-center text-sm text-muted-foreground">Tidak ada truk dengan status ini.</p>}
      </CardContent>
    </Card>
  )
}
