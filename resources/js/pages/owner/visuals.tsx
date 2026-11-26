// The charts of Ringkasan (not a page). Colours: one per company as its badge; jalan / bengkel / nganggur as Status Truk.
import { Link, router } from '@inertiajs/react'
import { Check } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Co } from './parts'

export type CompanyFigure = { code: string; name: string; sales: number; margin: number }
export type FleetRow = { truck_id: number; truck: string; partner: string | null; trips: number; profit: number; days: DayCount }
export type DayCount = { trip: number; workshop: number; idle: number }
export type FleetDay = DayCount & { date: string; label: string }
export type AgingRow = { code: string } & Record<string, number | string>

const companies = { HL: { label: 'Hauling', color: '#2563eb' }, WS: { label: 'Bengkel', color: '#f59e0b' }, KT: { label: 'Kantin', color: '#10b981' } } satisfies ChartConfig
const DAY = { trip: ['Jalan', '#0ea5e9'], workshop: ['Bengkel', '#f97316'], idle: ['Nganggur', '#d4d4d8'] } as const
const dayConfig = { trip: { label: 'Jalan', color: DAY.trip[1] }, workshop: { label: 'Bengkel', color: DAY.workshop[1] }, idle: { label: 'Nganggur', color: DAY.idle[1] } } satisfies ChartConfig
const axis = { tickLine: false, axisLine: false, fontSize: 11 } as const
const total = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0)

// a calm blue-grey family, one [fill, text] per company by its place in the list, so any number of companies (a second Bengkel) still gets its own
const SHADES: [string, string][] = [['#334155', '#fff'], ['#3b82f6', '#fff'], ['#93c5fd', '#1e3a8a'], ['#6366f1', '#fff'], ['#38bdf8', '#0c4a6e'], ['#94a3b8', '#0f172a']]
const SHEEN = 'linear-gradient(180deg, rgba(255,255,255,.22), rgba(255,255,255,0))'

/**
 * The picked period as one summed bar (user, 2026-11-26), narrow enough for a third of the page: a bar of pendapatan by company
 * and, under it, one line per company (tick, name, rupiah, %); then a bar of biaya and laba with a line each. A tick adds or
 * removes a company; the name opens its lines in Laba Rugi (`href(code)`). Whatever companies the page sends are shown.
 */
export function CompanyChart({ data, href }: { data: CompanyFigure[]; href: (code: string) => string }) {
  const [on, setOn] = useState<string[]>(() => data.map(d => d.code))
  const shade = (code: string) => SHADES[data.findIndex(d => d.code === code) % SHADES.length]
  const picked = data.filter(d => on.includes(d.code))
  const sales = picked.reduce((n, d) => n + d.sales, 0)
  const margin = picked.reduce((n, d) => n + d.margin, 0)
  const cost = sales - margin
  const loss = margin < 0
  const share = (v: number) => (sales ? pct(v / sales, 0, false) : '–')
  const kept = sales ? Math.max(0, Math.min(margin, sales)) / sales * 100 : 0
  const seg = 'flex min-w-1.5 items-center justify-center overflow-hidden rounded-md px-1 text-[11px] font-semibold whitespace-nowrap transition-[flex-grow] duration-500'
  // one line: marker, name, rupiah, share
  const line = (key: string, marker: ReactNode, name: ReactNode, value: string, part: string, tone?: string, dim?: boolean) => (
    <li key={key} className={cn('flex items-center gap-2 text-sm', dim && 'opacity-45')}>
      {marker}<span className="min-w-0 flex-1 truncate">{name}</span>
      <span className={cn('font-semibold tabular-nums', tone)}>{value}</span><span className="w-10 text-right text-xs text-muted-foreground tabular-nums">{part}</span>
    </li>
  )
  const dot = (color: string) => <span className="mx-1 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />

  return (
    <div className="grid gap-4">
      <div>
        <div className="text-xs text-muted-foreground">Total pendapatan · {picked.length === data.length ? `${data.length} perusahaan` : `${picked.length} dari ${data.length} perusahaan`}</div>
        <div className="text-3xl font-semibold tracking-tight tabular-nums">{jt(sales)}</div>
      </div>

      <section className="grid gap-2">
        <div className="flex h-8 gap-0.5">
          {picked.filter(d => d.sales > 0).map(d => (
            <div key={d.code} className={seg} style={{ flexGrow: d.sales, flexBasis: 0, backgroundColor: shade(d.code)[0], backgroundImage: SHEEN, color: shade(d.code)[1] }}>
              {d.sales / sales > 0.15 && share(d.sales)}
            </div>
          ))}
          {sales === 0 && <div className="flex flex-1 items-center rounded-md bg-muted/60 px-3 text-xs text-muted-foreground">{picked.length ? 'belum ada penjualan' : 'pilih perusahaan'}</div>}
        </div>
        <ul className="grid gap-1.5">
          {data.map(d => {
            const active = on.includes(d.code)
            const marker = (
              <button type="button" aria-pressed={active} aria-label={`${active ? 'Keluarkan' : 'Masukkan'} ${d.name}`} onClick={() => setOn(active ? on.filter(c => c !== d.code) : [...on, d.code])}
                className="grid size-5 shrink-0 place-items-center rounded-full transition-colors" style={active ? { backgroundColor: shade(d.code)[0], color: shade(d.code)[1] } : { boxShadow: 'inset 0 0 0 1.5px var(--border)' }}>
                {active && <Check className="size-3" strokeWidth={3} />}
              </button>
            )
            return line(d.code, marker, <Link href={href(d.code)} className="hover:underline">{d.name}</Link>, active ? jt(d.sales) : '–', active ? share(d.sales) : '', undefined, !active)
          })}
        </ul>
      </section>

      <section className="grid gap-2 border-t pt-4">
        <div className="flex h-8 gap-0.5">
          {sales > 0 && <>
            <div className={cn(seg, loss ? 'bg-red-200 text-red-900 dark:bg-red-500/30 dark:text-red-100' : 'bg-sky-200 text-sky-900 dark:bg-sky-500/30 dark:text-sky-100')} style={{ flexGrow: 100 - kept, flexBasis: 0 }}>{pct(cost / sales, 0, false)}</div>
            {kept > 0 && <div className={cn(seg, 'bg-emerald-600 text-white')} style={{ flexGrow: kept, flexBasis: 0, backgroundImage: SHEEN }}>{kept > 12 && pct(margin / sales, 0, false)}</div>}
          </>}
          {sales === 0 && <div className="flex flex-1 items-center rounded-md bg-muted/60 px-3 text-xs text-muted-foreground">belum ada penjualan</div>}
        </div>
        <ul className="grid gap-1.5">
          {line('cost', dot(loss ? '#fca5a5' : '#7dd3fc'), 'Biaya', sales ? jt(cost) : '–', sales ? pct(cost / sales, 0, false) : '')}
          {line('profit', dot(loss ? '#dc2626' : '#059669'), loss ? 'Rugi' : 'Laba', jt(margin), sales ? pct(margin / sales, 0, false) : '', loss ? 'text-red-600' : margin > 0 ? 'text-emerald-700' : undefined)}
        </ul>
      </section>
    </div>
  )
}

export const DayBar = ({ days, className }: { days: DayCount; className?: string }) => {
  const n = total(days)
  return (
    <span className={cn('flex h-2.5 overflow-hidden rounded-full bg-muted', className)} title={(Object.keys(DAY) as (keyof DayCount)[]).map(k => `${DAY[k][0]} ${days[k]} hari`).join(' · ')}>
      {n > 0 && (Object.keys(DAY) as (keyof DayCount)[]).map(k => days[k] > 0 && <span key={k} style={{ width: `${(days[k] / n) * 100}%`, backgroundColor: DAY[k][1] }} />)}
    </span>
  )
}

/** Every truck: how it spent the days, and its laba left (rugi) or right (untung) of zero; opens its story. */
export function TruckBoard({ rows, periodId }: { rows: FleetRow[]; periodId: number | null }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Belum ada truk di periode ini.</p>
  const most = Math.max(1, ...rows.map(r => Math.abs(r.profit)))
  return (
    <div className="grid gap-0.5 text-sm">
      <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1.4fr)_6rem] gap-3 pb-1 text-xs text-muted-foreground"><span>Truk</span><span>Hari</span><span className="text-center">Rugi · untung</span><span className="text-right">Laba</span></div>
      {rows.map(r => (
        <Link key={r.truck_id} href={route('hauling.trucks.show', { company: 'HL', truck: r.truck_id, ...(periodId && { period: periodId }) })}
          className="-mx-2 grid grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1.4fr)_6rem] items-center gap-3 rounded-md px-2 py-1 hover:bg-muted/60">
          <span className="truncate font-medium" title={r.partner ?? 'Milik sendiri'}>{r.truck} <span className="text-xs font-normal text-muted-foreground">{r.trips} rit</span></span>
          <DayBar days={r.days} />
          <span className="relative h-3.5">
            <span className="absolute inset-y-0 left-1/2 w-px bg-border" />
            <span className={cn('absolute inset-y-0 rounded-sm', r.profit < 0 ? 'right-1/2 bg-red-500' : 'left-1/2 bg-emerald-500')} style={{ width: `${(Math.abs(r.profit) / most) * 50}%` }} />
          </span>
          <span className={cn('text-right tabular-nums', r.profit < 0 && 'text-red-600')}>{jt(r.profit)}</span>
        </Link>
      ))}
    </div>
  )
}

/** The fleet's truck-days: the split so far, then each day of the period. */
export function FleetDays({ days }: { days: FleetDay[] }) {
  if (!days.length) return <p className="text-sm text-muted-foreground">Belum ada hari di periode ini.</p>
  const sum = days.reduce<DayCount>((a, d) => ({ trip: a.trip + d.trip, workshop: a.workshop + d.workshop, idle: a.idle + d.idle }), { trip: 0, workshop: 0, idle: 0 })
  const n = total(sum) || 1
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-3 gap-2">
        {(Object.keys(DAY) as (keyof DayCount)[]).map(k => (
          <div key={k} className="border-l-4 pl-2" style={{ borderColor: DAY[k][1] }}>
            <div className="text-xl font-semibold tabular-nums">{pct(sum[k] / n, 0, false)}</div>
            <div className="text-xs text-muted-foreground">{DAY[k][0]} · {num(sum[k])} hari truk</div>
          </div>
        ))}
      </div>
      <ChartContainer config={dayConfig} className="h-40 w-full">
        <BarChart data={days} barCategoryGap={2}>
          <XAxis dataKey="label" {...axis} minTickGap={16} />
          <YAxis {...axis} width={24} allowDecimals={false} />
          <ChartTooltip content={<ChartTooltipContent />} />
          {(Object.keys(DAY) as (keyof DayCount)[]).map(k => <Bar key={k} dataKey={k} stackId="d" fill={`var(--color-${k})`} />)}
        </BarChart>
      </ChartContainer>
    </div>
  )
}

const AGE_TONE: Record<string, string> = { current: '#94a3b8', d30: '#fbbf24', d60: '#f97316', d90: '#ef4444', older: '#991b1b' }

/** What customers owe per company, by how late: one scale, so the bars compare. */
export function Aging({ rows, ages, href }: { rows: AgingRow[]; ages: Record<string, string>; href: string }) {
  const sum = (r: AgingRow) => Object.keys(ages).reduce((n, a) => n + Number(r[a]), 0)
  const most = Math.max(1, ...rows.map(sum))
  return (
    <div className="grid gap-3 text-sm">
      {rows.map(r => (
        <Link key={r.code} href={href} className="-mx-2 grid grid-cols-[2.25rem_minmax(0,1fr)_7rem] items-center gap-3 rounded-md px-2 py-1 hover:bg-muted/60">
          <Co code={r.code} />
          <span className="flex h-5" title={Object.entries(ages).map(([a, label]) => `${label}: ${rp(Number(r[a]))}`).join('\n')}>
            {Object.keys(ages).map(a => Number(r[a]) > 0 && <span key={a} className="first:rounded-l-sm last:rounded-r-sm" style={{ width: `${(Number(r[a]) / most) * 100}%`, backgroundColor: AGE_TONE[a] }} />)}
          </span>
          <span className="text-right tabular-nums">{jt(sum(r))}</span>
        </Link>
      ))}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {Object.entries(ages).map(([a, label]) => <span key={a} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ backgroundColor: AGE_TONE[a] }} />{label}</span>)}
      </div>
    </div>
  )
}

/** Rows with a bar of their share of the biggest. */
export function BarRows({ items, empty, tone }: { items: { key: string; left: ReactNode; value: number; right: string; href: string }[]; empty: string; tone: string }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">{empty}</p>
  const most = Math.max(...items.map(i => Math.abs(i.value))) || 1
  return (
    <ul className="grid gap-1 text-sm">
      {items.map(i => (
        <li key={i.key}><Link href={i.href} className="-mx-2 block rounded-md px-2 py-1 hover:bg-muted/60">
          <span className="flex justify-between gap-3"><span className="min-w-0">{i.left}</span><span className="whitespace-nowrap tabular-nums">{i.right}</span></span>
          <span className="mt-1 block h-1.5 rounded-full bg-muted"><span className={cn('block h-full min-w-1 rounded-full', tone)} style={{ width: `${(Math.abs(i.value) / most) * 100}%` }} /></span>
        </Link></li>
      ))}
    </ul>
  )
}
