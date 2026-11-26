// Not a page: the truck table of Status Truk and the Dasbor's summary of it (App\Services\Hauling\TruckStatus).
import { Link, router } from '@inertiajs/react'
import { AlertTriangle, ArrowDown, ArrowRight, ArrowUp, Fuel, Search, TrendingDown, Truck as TruckIcon, Wrench } from 'lucide-react'
import { cloneElement, type ReactNode, useState } from 'react'
import { StatusChip, type StatusStyle } from '@/components/status-board'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { jt, num, pct, rp, when } from '@/lib/format'
import { cn } from '@/lib/utils'

export type TruckRow = {
  id: number; code: string; plate: string | null; own: boolean; partner: string | null
  status: 'trip' | 'workshop' | 'idle' | 'inactive'; detail: string; since: string | null; idleLong: boolean; stuck: boolean
  trips: number; profit: number | null; fuelVariance: number
  profitParts: { income: number; wages: number; fuel: number; workshop: number; other: number; leasing: number } | null
}

const COSTS = [['wages', 'Upah sopir'], ['fuel', 'Klaim solar'], ['workshop', 'Bengkel'], ['other', 'Biaya lain'], ['leasing', 'Leasing']] as const

export const STATUS: Record<TruckRow['status'], StatusStyle> = {
  trip: { label: 'Jalan', dot: 'bg-sky-500', tile: 'border-sky-300 bg-sky-50 dark:border-sky-500/40 dark:bg-sky-500/10', icon: TruckIcon, hint: 'ada surat tugas yang belum tiba.' },
  workshop: { label: 'Di bengkel', dot: 'bg-orange-500', tile: 'border-orange-300 bg-orange-50 dark:border-orange-500/40 dark:bg-orange-500/10', icon: Wrench, hint: 'ada work order Bengkel yang belum keluar.' },
  idle: { label: 'Siap', dot: 'bg-emerald-500', tile: 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-500/40 dark:bg-emerald-500/10', icon: TruckIcon, hint: 'bebas, tidak jalan dan tidak di bengkel.' },
  inactive: { label: 'Nonaktif', dot: 'bg-zinc-400', tile: 'border-dashed bg-muted/40 opacity-70', icon: TruckIcon, hint: 'Aktif tidak dicentang di Master → Truk, mis. dijual atau tidak dipakai lagi.' },
}

const IDLE = 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300'

/** What needs a look first: in the workshop, a trip left open or idle for days, on a trip, ready, switched off. */
export const rank = (t: TruckRow) => (t.idleLong || t.stuck ? 1 : { workshop: 0, trip: 2, idle: 3, inactive: 4 }[t.status])

/** The flags beside the statuses: shown, as a chip, only once they count a truck. */
const FLAGS = { idleLong: ['Nganggur ≥3 hari', 'siap, tapi tidak jalan 3 hari atau lebih.'], stuck: ['Belum ditutup ≥2 hari', 'surat tugas 2 hari atau lebih tanpa timbangan: isi timbangannya atau batalkan.'] } as const
const matches = (t: TruckRow, only: string | null) => !only || (only === 'idleLong' || only === 'stuck' ? t[only] : t.status === only)

type SortKey = 'code' | 'status' | 'trips' | 'profit' | 'fuelVariance'

/** Status Truk: one row per truck so rit, laba and solar line up to compare (user, 2026-11-03); the chips and search filter, the headers sort. */
export function TruckStatusBoard({ trucks, tolerance, scope, initial, sortBy }: { trucks: TruckRow[]; tolerance: number; scope: string; initial?: string | null; sortBy?: string | null }) {
  const [only, setOnly] = useState<string | null>(initial ?? null)
  const [q, setQ] = useState('')
  // a Dasbor link may open it sorted: ?urut=laba (biggest loss first) or ?urut=solar (most over first)
  const [sort, setSort] = useState<[SortKey, 'asc' | 'desc']>(sortBy === 'laba' ? ['profit', 'asc'] : sortBy === 'solar' ? ['fuelVariance', 'desc'] : ['status', 'asc'])
  const words = q.toUpperCase().split(/\s+/).filter(Boolean)
  const value = (t: TruckRow, k: SortKey) => (k === 'status' ? rank(t) : t[k])
  const rows = trucks
    .filter(t => matches(t, only) && words.every(w => `${t.code} ${t.plate ?? ''} ${t.partner ?? ''}`.toUpperCase().includes(w)))
    .sort((a, b) => {
      const [k, dir] = sort
      const x = value(a, k), y = value(b, k)
      if (x === null || y === null) return x === y ? a.code.localeCompare(b.code) : x === null ? 1 : -1 // no laba yet: last either way
      return (x < y ? -1 : x > y ? 1 : a.code.localeCompare(b.code)) * (dir === 'asc' ? 1 : -1)
    })
  const chips: [string, string, string, number, string][] = [
    ...Object.entries(STATUS).map(([key, s]): [string, string, string, number, string] => [key, s.label, s.hint, trucks.filter(t => t.status === key).length, s.dot]),
    ...(['idleLong', 'stuck'] as const).map((key): [string, string, string, number, string] => [key, FLAGS[key][0], FLAGS[key][1], trucks.filter(t => t[key]).length, 'bg-amber-500']),
  ]
  // help: shown on hover over the header (dotted underline); a click still sorts
  const head = (k: SortKey, label: string, className?: string, help?: ReactNode) => {
    const button = <button type="button" onClick={() => setSort([k, sort[0] === k && sort[1] === 'asc' ? 'desc' : 'asc'])}
      className={cn('inline-flex items-center gap-1 hover:text-foreground', help && 'underline decoration-dotted underline-offset-4')} />
    const content = <>{label}{sort[0] === k && (sort[1] === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}</>
    return (
      <TableHead className={className} aria-sort={sort[0] === k ? (sort[1] === 'asc' ? 'ascending' : 'descending') : undefined}>
        {help
          ? <Tooltip><TooltipTrigger render={button}>{content}</TooltipTrigger><TooltipContent className="max-w-xs">{help}</TooltipContent></Tooltip>
          : cloneElement(button, {}, content)}
      </TableHead>
    )
  }
  // what each badge means (user, 2026-11-23): the statuses, then the flags that override the badge
  const legend = (
    <div className="grid gap-1.5 text-xs">
      {[...Object.values(STATUS).map(s => [s.label, s.hint, s.dot] as const), ...Object.values(FLAGS).map(([l, h]) => [l, h, 'bg-amber-500'] as const)].map(([l, h, dot]) => (
        <div key={l} className="flex gap-2"><span className={cn('mt-1 size-2 shrink-0 rounded-full', dot)} /><span><b>{l}</b>: {h}</span></div>
      ))}
    </div>
  )
  const badge = (t: TruckRow) => {
    const s = STATUS[t.status]
    const flag = t.idleLong ? 'Nganggur' : t.stuck ? 'Belum ditutup' : null
    return <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap', flag ? IDLE : s.tile)}>
      {flag ? <AlertTriangle className="size-3.5" /> : <s.icon className="size-3.5" />} {flag ?? s.label}
    </span>
  }
  // the arrow only marks a loss (below zero); the hover shows what makes up the figure
  const profit = (t: TruckRow) => (t.profit === null ? '–' : (
    <Tooltip>
      <TooltipTrigger render={<button type="button" onClick={e => e.stopPropagation()} className="inline-flex cursor-help items-center gap-1 underline decoration-dotted underline-offset-4" />}>
        {t.profit < 0 && <TrendingDown className="size-3.5" aria-label="rugi" />}{rp(t.profit)}
      </TooltipTrigger>
      {t.profitParts && (
        <TooltipContent className="grid gap-1 text-xs">
          <p className="font-medium">{t.profit < 0 ? 'Rugi: biaya lebih besar dari pendapatan' : 'Laba: pendapatan dikurangi biaya'}</p>
          <table className="tabular-nums"><tbody>
            <tr><td className="pr-4">Pendapatan</td><td className="text-right">{rp(t.profitParts.income)}</td></tr>
            {COSTS.filter(([k]) => t.profitParts![k]).map(([k, label]) => <tr key={k}><td className="pr-4">− {label}</td><td className="text-right">{rp(t.profitParts![k])}</td></tr>)}
            <tr className="border-t font-medium"><td className="pr-4 pt-1">Laba</td><td className="pt-1 text-right">{rp(t.profit)}</td></tr>
          </tbody></table>
        </TooltipContent>
      )}
    </Tooltip>
  ))
  const detail = (t: TruckRow) => <>{t.detail}{t.since && <span className="text-muted-foreground"> · sejak {when(t.since, { year: false })}</span>}</>

  return (
    <Card className="gap-0 pb-0">
      <CardHeader className="pb-3">
        <CardTitle>Status truk sekarang</CardTitle>
        <div className="flex flex-wrap gap-2 pt-1">
          {/* a status nobody is in only clutters: Nonaktif and the flags show once they count someone */}
          {chips.filter(([key, , , n]) => n > 0 || !['idleLong', 'stuck', 'inactive'].includes(key)).map(([key, label, hint, n, dot]) => (
            <StatusChip key={key} label={label} hint={hint} n={n} dot={dot} pressed={only === key} onClick={() => setOnly(only === key ? null : key)} />
          ))}
          <div className="relative ml-auto">
            <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari truk, plat, mitra…" aria-label="Cari truk" className="h-8 w-56 pl-8" />
          </div>
        </div>
      </CardHeader>
      <Table>
        <TableHeader className="bg-muted/50"><TableRow>
          {head('code', 'Truk', 'pl-4')}
          {head('status', 'Status', undefined, legend)}
          <TableHead className="hidden md:table-cell">Sedang apa</TableHead>
          {head('trips', `Rit ${scope}`, 'hidden text-right sm:table-cell')}
          {head('profit', `Laba ${scope}`, 'hidden text-right sm:table-cell')}
          {head('fuelVariance', 'Solar vs standar', 'hidden pr-4 text-right sm:table-cell')}
        </TableRow></TableHeader>
        <TableBody>
          {rows.map(t => (
            <TableRow key={t.id} className={cn('cursor-pointer', t.status === 'inactive' && 'text-muted-foreground')} onClick={() => router.visit(route('hauling.trucks.show', { truck: t.id }))}>
              <TableCell className="pl-4 align-top whitespace-normal">
                <Link href={route('hauling.trucks.show', { truck: t.id })} className="font-semibold text-primary hover:underline" onClick={e => e.stopPropagation()}>{t.code}</Link>
                <div className="text-xs text-muted-foreground">{t.plate ?? '–'} · {t.own ? 'Milik sendiri' : t.partner ?? 'Mitra'}</div>
                <div className="text-xs md:hidden">{detail(t)}</div>
              </TableCell>
              <TableCell className="align-top">{badge(t)}
                <div className={cn('mt-1 text-xs tabular-nums sm:hidden', t.profit !== null && t.profit < 0 && 'font-medium text-red-600')}>{t.profit !== null && <>laba {profit(t)}</>}</div>
              </TableCell>
              <TableCell className="hidden align-top whitespace-normal md:table-cell">{detail(t)}</TableCell>
              <TableCell className="hidden text-right align-top tabular-nums sm:table-cell">{num(t.trips)}</TableCell>
              <TableCell className={cn('hidden text-right align-top tabular-nums whitespace-nowrap sm:table-cell', t.profit !== null && t.profit < 0 && 'font-medium text-red-600')}>{profit(t)}</TableCell>
              <TableCell className={cn('hidden pr-4 text-right align-top tabular-nums sm:table-cell', t.fuelVariance > tolerance && 'font-medium text-red-600')}>
                {t.fuelVariance ? <span className="inline-flex items-center gap-1">{t.fuelVariance > tolerance && <Fuel className="size-3.5" />}{pct(t.fuelVariance, 1)}</span> : '–'}
              </TableCell>
            </TableRow>
          ))}
          {rows.length === 0 && <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">Tidak ada truk yang cocok.</TableCell></TableRow>}
        </TableBody>
      </Table>
    </Card>
  )
}

/** The Dasbor's "Saat ini" card: the count per status now, each opening Status Truk on it. */
export function TruckStatusSummary({ trucks, query }: { trucks: TruckRow[]; query: Record<string, unknown> }) {
  const page = (q: Record<string, string> = {}) => route('hauling.trucks.status', { ...query, ...q })
  const chips: [string, string, number, string][] = [
    ...Object.entries(STATUS).map(([key, s]): [string, string, number, string] => [key, s.label, trucks.filter(t => t.status === key).length, s.dot]),
    ...(['idleLong', 'stuck'] as const).map((key): [string, string, number, string] => [key, FLAGS[key][0], trucks.filter(t => t[key]).length, 'bg-amber-500']),
  ]
  return (
    <Card size="sm" className="relative h-full gap-2 overflow-hidden bg-gradient-to-br from-sky-50/70 to-card shadow-xs dark:from-sky-500/5">
      <span className="absolute inset-y-0 left-0 w-1 bg-sky-400" />
      <CardHeader className="pl-5">
        <CardDescription className="text-xs font-medium tracking-wide uppercase">Truk sekarang</CardDescription>
        <CardAction><Link href={page()} className="text-xs text-muted-foreground hover:text-foreground">Status truk <ArrowRight className="inline size-3" /></Link></CardAction>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-1.5 pl-5">
        {chips.filter(([key, , n]) => n > 0 || !['idleLong', 'stuck', 'inactive'].includes(key)).map(([key, label, n, dot]) => (
          <Link key={key} href={page({ status: key })} className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs transition-colors hover:bg-muted">
            <span className={cn('size-2 rounded-full', dot)} /> {label} <b className="tabular-nums">{n}</b>
          </Link>
        ))}
      </CardContent>
    </Card>
  )
}

/** The Dasbor's "Periode" line: trucks that lost money or burned fuel over tolerance in the scope, each count opening Status Truk sorted on it. */
export function TruckProblems({ trucks, tolerance, query }: { trucks: TruckRow[]; tolerance: number; query: Record<string, unknown> }) {
  const page = (q: Record<string, string>) => route('hauling.trucks.status', { ...query, ...q })
  const problems: [string, number, Record<string, string>][] = [
    ['rugi', trucks.filter(t => t.profit !== null && t.profit < 0).length, { urut: 'laba' }],
    [`solar di atas toleransi ${pct(tolerance, 0, false)}`, trucks.filter(t => t.fuelVariance > tolerance).length, { urut: 'solar' }],
  ]
  const shown = problems.filter(([, n]) => n)
  return (
    <p className="text-sm text-muted-foreground">
      {shown.length ? shown.map(([label, n, q], i) => <span key={label}>{i > 0 && ' · '}<Link href={page(q)} className="font-medium text-red-600 hover:underline">{n} truk {label}</Link></span>)
        : 'Tidak ada truk rugi atau solar di atas toleransi.'}
    </p>
  )
}
