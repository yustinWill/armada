// Not a page: the truck table of Status Truk and the Dasbor's summary of it (App\Services\Hauling\TruckStatus).
import { Link, router } from '@inertiajs/react'
import { AlertTriangle, ArrowDown, ArrowRight, ArrowUp, Fuel, Search, TrendingDown, Truck as TruckIcon, Wrench } from 'lucide-react'
import { useState } from 'react'
import type { StatusStyle } from '@/components/status-board'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { jt, num, pct, rp } from '@/lib/format'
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

const IDLE = 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300'

/** What needs a look first: in the workshop, idle for days, on a trip, ready, switched off. */
export const rank = (t: TruckRow) => (t.idleLong ? 1 : { workshop: 0, trip: 2, idle: 3, inactive: 4 }[t.status])

type SortKey = 'code' | 'status' | 'trips' | 'profit' | 'fuelVariance'

/** Status Truk: one row per truck so rit, laba and solar line up to compare (user, 2026-11-03); the chips and search filter, the headers sort. */
export function TruckStatusBoard({ trucks, tolerance, scope, initial }: { trucks: TruckRow[]; tolerance: number; scope: string; initial?: string | null }) {
  const [only, setOnly] = useState<string | null>(initial ?? null)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<[SortKey, 'asc' | 'desc']>(['status', 'asc'])
  const words = q.toUpperCase().split(/\s+/).filter(Boolean)
  const value = (t: TruckRow, k: SortKey) => (k === 'status' ? rank(t) : t[k])
  const rows = trucks
    .filter(t => (!only || (only === 'idleLong' ? t.idleLong : t.status === only)) && words.every(w => `${t.code} ${t.plate ?? ''} ${t.partner ?? ''}`.toUpperCase().includes(w)))
    .sort((a, b) => {
      const [k, dir] = sort
      const x = value(a, k), y = value(b, k)
      if (x === null || y === null) return x === y ? a.code.localeCompare(b.code) : x === null ? 1 : -1 // no laba yet: last either way
      return (x < y ? -1 : x > y ? 1 : a.code.localeCompare(b.code)) * (dir === 'asc' ? 1 : -1)
    })
  const chips: [string, string, number, string][] = [
    ...Object.entries(STATUS).map(([key, s]): [string, string, number, string] => [key, s.label, trucks.filter(t => t.status === key).length, s.dot]),
    ['idleLong', 'Nganggur ≥3 hari', trucks.filter(t => t.idleLong).length, 'bg-amber-500'],
  ]
  const head = (k: SortKey, label: string, className?: string) => (
    <TableHead className={className} aria-sort={sort[0] === k ? (sort[1] === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => setSort([k, sort[0] === k && sort[1] === 'asc' ? 'desc' : 'asc'])} className="inline-flex items-center gap-1 hover:text-foreground">
        {label}{sort[0] === k && (sort[1] === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
      </button>
    </TableHead>
  )
  const badge = (t: TruckRow) => {
    const s = STATUS[t.status]
    return <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap', t.idleLong ? IDLE : s.tile)}>
      {t.idleLong ? <AlertTriangle className="size-3.5" /> : <s.icon className="size-3.5" />} {t.idleLong ? 'Nganggur' : s.label}
    </span>
  }
  const profit = (t: TruckRow) => (t.profit === null ? '–' : <span className="inline-flex items-center gap-1">{t.profit < 0 && <TrendingDown className="size-3.5" />}{rp(t.profit)}</span>)
  const detail = (t: TruckRow) => <>{t.detail}{t.since && <span className="text-muted-foreground"> · sejak {t.since}</span>}</>

  return (
    <Card className="gap-0 pb-0">
      <CardHeader className="pb-3">
        <CardTitle>Status truk sekarang</CardTitle>
        <CardDescription>Jalan = ada surat tugas belum selesai · Di bengkel = work order belum keluar · Siap = bebas. Klik status untuk menyaring, judul kolom untuk mengurutkan.</CardDescription>
        <div className="flex flex-wrap gap-2 pt-1">
          {chips.filter(([key, , n]) => n > 0 || key !== 'idleLong').map(([key, label, n, dot]) => (
            <button key={key} type="button" aria-pressed={only === key} onClick={() => setOnly(only === key ? null : key)}
              className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm transition-colors', only === key ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted')}>
              <span className={cn('size-2.5 rounded-full', dot)} /> {label} <b className="tabular-nums">{n}</b>
            </button>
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
          {head('status', 'Status')}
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
