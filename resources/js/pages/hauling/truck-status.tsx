// Not a page: the truck board of Status Truk and the Dasbor's summary of it (App\Services\Hauling\TruckStatus) on the shared StatusBoard.
import { Link } from '@inertiajs/react'
import { ArrowRight, Fuel, TrendingDown, Truck as TruckIcon, Wrench } from 'lucide-react'
import { StatusBoard, type StatusStyle } from '@/components/status-board'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
export const rank = (t: TruckRow) => (t.idleLong ? 1 : { workshop: 0, trip: 2, idle: 3, inactive: 4 }[t.status])

export function TruckStatusBoard({ trucks, tolerance, scope, initial }: { trucks: TruckRow[]; tolerance: number; scope: string; initial?: string | null }) {
  return (
    <StatusBoard title="Status truk sekarang" statuses={STATUS} idleLabel="Nganggur ≥3 hari" initial={initial} showAll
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

/** Why a truck needs a look, worst first; a truck with none is left off the Dasbor. */
function reasons(t: TruckRow, tolerance: number, scope: string): { text: string; tone: string }[] {
  return [
    t.status === 'workshop' && { text: `Di bengkel · ${t.detail}${t.since ? `, sejak ${t.since}` : ''}`, tone: 'text-orange-700 dark:text-orange-400' },
    t.idleLong && { text: `Nganggur · ${t.detail}`, tone: 'text-amber-700 dark:text-amber-400' },
    t.profit !== null && t.profit < 0 && { text: `Rugi ${jt(-t.profit)} ${scope}`, tone: 'text-red-600' },
    t.fuelVariance > tolerance && { text: `Solar ${pct(t.fuelVariance)} di atas standar`, tone: 'text-red-600' },
  ].filter(r => !!r)
}

/** The Dasbor's card: the count per status (each opens Status Truk on it) and only the trucks that need a look. */
export function TruckStatusSummary({ trucks, tolerance, scope, query }: { trucks: TruckRow[]; tolerance: number; scope: string; query: Record<string, unknown> }) {
  const SHOWN = 8
  const page = (status?: string) => route('hauling.trucks.status', { ...query, ...(status ? { status } : {}) })
  const attention = [...trucks].sort((a, b) => rank(a) - rank(b))
    .map(t => ({ t, why: reasons(t, tolerance, scope) })).filter(x => x.why.length)
  const chips: [string, string, number, string][] = [
    ...Object.entries(STATUS).map(([key, s]): [string, string, number, string] => [key, s.label, trucks.filter(t => t.status === key).length, s.dot]),
    ['idleLong', 'Nganggur ≥3 hari', trucks.filter(t => t.idleLong).length, 'bg-amber-500'],
  ]

  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>Truk sekarang</CardTitle>
        <CardDescription>{attention.length ? `${attention.length} truk perlu dilihat; yang lain jalan atau siap.` : 'Tidak ada truk yang perlu dilihat.'}</CardDescription>
        <CardAction><Button variant="ghost" size="sm" render={<Link href={page()} />}>Status truk <ArrowRight /></Button></CardAction>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex flex-wrap gap-2">
          {chips.filter(([key, , n]) => n > 0 || key !== 'idleLong').map(([key, label, n, dot]) => (
            <Link key={key} href={page(key)} className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm transition-colors hover:bg-muted">
              <span className={cn('size-2.5 rounded-full', dot)} /> {label} <b className="tabular-nums">{n}</b>
            </Link>
          ))}
        </div>
        {attention.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {attention.slice(0, SHOWN).map(({ t, why }) => (
              <li key={t.id}>
                <Link href={route('hauling.trucks.show', { truck: t.id })} className="grid gap-x-4 gap-y-0.5 px-3 py-2 text-sm hover:bg-muted/50 sm:grid-cols-[11rem_1fr]">
                  <span><b>{t.code}</b> <span className="text-xs text-muted-foreground">{t.own ? 'milik sendiri' : t.partner ?? 'mitra'}</span></span>
                  <span className="flex flex-wrap gap-x-3">{why.map(r => <span key={r.text} className={r.tone}>{r.text}</span>)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {attention.length > SHOWN && <Link href={page()} className="text-sm text-primary hover:underline">+{attention.length - SHOWN} truk lagi di Status Truk</Link>}
      </CardContent>
    </Card>
  )
}
