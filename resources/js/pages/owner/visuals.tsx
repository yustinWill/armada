// The charts of Ringkasan (not a page). Colours: one per company as its badge; jalan / bengkel / nganggur as Status Truk.
import { Link, router } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Co } from './parts'

export type TrendPoint = { code: string; name: string; picked: boolean; trips: number; sales: Record<string, number>; margin: Record<string, number> }
export type FleetRow = { truck_id: number; truck: string; partner: string | null; trips: number; profit: number; days: DayCount }
export type DayCount = { trip: number; workshop: number; idle: number }
export type FleetDay = DayCount & { date: string; label: string }
export type AgingRow = { code: string } & Record<string, number | string>

const companies = { HL: { label: 'Hauling', color: '#2563eb' }, WS: { label: 'Bengkel', color: '#f59e0b' }, KT: { label: 'Kantin', color: '#10b981' } } satisfies ChartConfig
const DAY = { trip: ['Jalan', '#0ea5e9'], workshop: ['Bengkel', '#f97316'], idle: ['Nganggur', '#d4d4d8'] } as const
const dayConfig = { trip: { label: 'Jalan', color: DAY.trip[1] }, workshop: { label: 'Bengkel', color: DAY.workshop[1] }, idle: { label: 'Nganggur', color: DAY.idle[1] } } satisfies ChartConfig
const axis = { tickLine: false, axisLine: false, fontSize: 11 } as const
const total = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0)

/** A KPI's last periods as small bars round zero, the picked one solid. */
export function Spark({ values, picked }: { values: { name: string; v: number }[]; picked: number }) {
  const hi = Math.max(0, ...values.map(x => x.v)), lo = Math.min(0, ...values.map(x => x.v)), span = hi - lo || 1
  return (
    <div className="mt-2 flex h-9 items-stretch gap-1" role="img" aria-label={values.map(x => `${x.name} ${jt(x.v)}`).join(', ')}>
      {values.map((x, i) => (
        <span key={x.name} title={`${x.name}: ${rp(x.v)}`} className="relative flex-1">
          <span className={cn('absolute inset-x-0 min-h-px rounded-xs', x.v < 0 ? 'bg-red-500' : 'bg-sky-600', i !== picked && 'opacity-30')}
            style={{ top: `${((hi - Math.max(x.v, 0)) / span) * 100}%`, height: `${(Math.abs(x.v) / span) * 100}%` }} />
        </span>
      ))}
    </div>
  )
}

/** Per company over the last periods; `pick` = the side stacked (sales) or beside each other (laba can be negative). */
export function TrendChart({ data, pick }: { data: TrendPoint[]; pick: 'sales' | 'margin' }) {
  const rows = data.map(d => ({ code: d.code, name: d.name, picked: d.picked, ...d[pick] }))
  return (
    <ChartContainer config={companies} className="h-56 w-full">
      <BarChart data={rows} className="cursor-pointer" onClick={e => {
        const p = rows.find(x => x.name === e?.activeLabel)
        if (p) router.get(location.pathname, { periode: p.code }, { preserveScroll: true })
      }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="name" {...axis} />
        <YAxis {...axis} width={52} tickFormatter={(v: number) => `${num(v / 1e6)} jt`} />
        <ReferenceLine y={0} stroke="var(--border)" />
        <ChartTooltip content={<ChartTooltipContent formatter={(v, n) => <span className="flex w-full justify-between gap-4"><span>{companies[n as keyof typeof companies].label}</span><span className="tabular-nums">{rp(Number(v))}</span></span>} />} />
        <ChartLegend content={<ChartLegendContent />} />
        {(['HL', 'WS', 'KT'] as const).map(c => (
          <Bar key={c} dataKey={c} stackId={pick === 'sales' ? 'all' : undefined} fill={`var(--color-${c})`} maxBarSize={48} radius={pick === 'sales' ? 0 : 2}>
            {rows.map(r => <Cell key={r.code} fillOpacity={r.picked ? 1 : 0.45} />)}
          </Bar>
        ))}
      </BarChart>
    </ChartContainer>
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
