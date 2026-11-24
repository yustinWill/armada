import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts'
import { type FleetDay, FleetDays } from '../owner/visuals'
import { FleetGrid, type GridRow } from './fleet-grid'
import { Link, router } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { FetchedAt } from '@/components/fetched-at'
import AppLayout from '@/layouts/app-layout'
import { Section } from '@/components/dash-section'
import { type TruckRow, TruckProblems, TruckStatusSummary } from './truck-status'
import { type Activity, ActivityFeed } from './activity-feed'
import { type PeriodChoice, PeriodPicker, type ScopeValue } from '@/components/period-picker'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { ago, jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'

type Point = { label: string; from: string; to: string; t: number; trips: number; income: number }
type Props = {
  scope: ScopeValue
  periods: PeriodChoice[]
  kpis: { trips: number; tonnes: number; trucks: number; income: number; profit: number; lossTrucks: number; fuelVariance: number; fuelLiters: number
    openTrips: number; openOldest: string | null; /* ISO */ openLate: number; pendingClaims: number; pendingAmount: number; pendingOver: number; pendingOldest: string | null
    receivable: number; receivableCustomers: number; overdue: number; overdueInvoices: number }
  chart: { by: 'day' | 'month'; points: Point[] }
  activity: Activity[]
  /** the same totals just before (previous period or an equally long range); null for all time or nothing before */
  compare: { label: string; trips: number; tonnes: number; income: number; profit: number } | null
  trucks: TruckRow[]
  tolerance: number
  fleet: GridRow[]
  fleetDays: FleetDay[]
}

function Stat({ label, value, note, tone, href, change, sub }: { label: string; value: string; note?: string; tone?: 'good' | 'bad' | 'warn'; href: string; change?: ReactNode; sub?: ReactNode }) {
  return (
    <Link href={href} className="group">
      <Card size="sm" className="h-full transition-colors group-hover:bg-muted/50">
        <CardHeader>
          <CardDescription className="flex items-center justify-between text-xs font-medium tracking-wide uppercase">
            {label} <ArrowRight className="size-3.5 opacity-40 transition-opacity group-hover:opacity-80" />
          </CardDescription>
          <div className="flex flex-wrap items-baseline gap-x-2"><span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>{change}</div>
          {note && <p className={cn('text-xs', { good: 'text-emerald-600', bad: 'text-red-600', warn: 'text-amber-600' }[tone ?? 'good'] ?? '', !tone && 'text-muted-foreground')}>{note}</p>}
          {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
        </CardHeader>
      </Card>
    </Link>
  )
}

const chartConfig = {
  trips: { label: 'Rit', color: '#93c5fd' },
  avg: { label: 'Rata-rata 7 hari', color: '#1d4ed8' },
} satisfies ChartConfig

/**
 * "↑ 12%" against the earlier figure (higher is better for every figure here). `money` shows the change in rupiah
 * instead: a profit near zero or crossing it makes a percentage meaningless.
 */
function Change({ now, before, money }: { now: number; before: number; money?: boolean }) {
  if (!before && !money) return <span className="text-xs text-muted-foreground">{now ? 'baru' : '–'}</span>
  const diff = now - before
  const tone = diff > 0 ? 'text-emerald-600' : diff < 0 ? 'text-red-600' : 'text-muted-foreground'
  return <span className={cn('text-xs font-medium tabular-nums', tone)}>
    {money ? `${diff >= 0 ? '+' : '−'}${jt(Math.abs(diff))}` : `${diff > 0 ? '↑' : diff < 0 ? '↓' : ''} ${pct(Math.abs(diff / before), 0, false)}`}
  </span>
}


export default function Dashboard({ scope, periods, kpis: k, chart, compare, activity, trucks, tolerance, fleet, fleetDays }: Props) {
  const inPeriod = scope.view === 'period' && scope.period ? { period: scope.period } : {} // list pages filter by period only
  // the 7 days up to each one, from the 7th on; a month's bar needs no average
  const points = chart.points.map((d, i, all) => ({ ...d, avg: chart.by === 'day' && i >= 6 ? all.slice(i - 6, i + 1).reduce((s, x) => s + x.trips, 0) / 7 : null }))
  const total = (key: 't' | 'trips') => points.reduce((s, d) => s + d[key], 0)
  const unit = chart.by === 'month' ? 'bulan' : 'hari'

  return (
    <AppLayout title="Dasbor">
      <Section title="Saat ini" live note="Tidak tergantung periode.">
        {/* the four counts 2×2, stretched to the feed's height: no blank on either side (user, 2026-11-03) */}
        <div className="grid gap-5 lg:grid-cols-5">
          <div className="grid grid-cols-2 gap-3 lg:col-span-2 lg:grid-rows-2">
            <Stat label="Surat tugas berjalan" value={num(k.openTrips)} href={route('hauling.trips.index', { tab: 'open' })}
              note={k.openLate ? `${k.openLate} lewat 24 jam belum tiba` : 'menunggu tiba'} tone={k.openLate ? 'bad' : k.openTrips ? 'warn' : undefined}
              sub={k.openOldest && `terlama berangkat ${ago(k.openOldest)}`} />
            <Stat label="Klaim solar menunggu" value={num(k.pendingClaims)} href={route('hauling.fuel-claims.index', { tab: 'pending' })}
              note={k.pendingOver ? `${k.pendingOver} di atas toleransi` : 'belum disetujui / dipotong'} tone={k.pendingOver ? 'bad' : k.pendingClaims ? 'warn' : undefined}
              sub={k.pendingClaims > 0 && `nilai ${jt(k.pendingAmount)} · terlama ${k.pendingOldest}`} />
            <Stat label="Piutang pelanggan" value={jt(k.receivable)} href={route('hauling.invoices.index', { status: 'open' })}
              note={k.overdue ? `${jt(k.overdue)} lewat jatuh tempo (${k.overdueInvoices} tagihan)` : 'belum ada yang lewat jatuh tempo'} tone={k.overdue ? 'bad' : 'good'}
              sub={`${k.receivableCustomers} pelanggan belum lunas`} />
            <TruckStatusSummary trucks={trucks} query={inPeriod} />
          </div>
          <div className="lg:col-span-3"><ActivityFeed items={activity} rows={6} all={route('hauling.activity')} /></div>
        </div>
      </Section>

      <Section title="Periode" action={<PeriodPicker value={scope} periods={periods} onPick={q => router.get(location.pathname, q, { preserveScroll: true, preserveState: true })} />}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Ritase" value={num(k.trips)} note={`${num(k.tonnes)} ton · ${k.trucks} truk`} href={route('hauling.trips.index', { tab: 'done', ...inPeriod })}
            change={compare && <Change now={k.trips} before={compare.trips} />} />
          <Stat label="Pendapatan" value={jt(k.income)} note="per truk di Laba per Truk" href={route('hauling.reports.show', { report: 'laba-truk', ...inPeriod })}
            change={compare && <Change now={k.income} before={compare.income} />} />
          <Stat label="Laba truk" value={jt(k.profit)} note={`${k.lossTrucks} truk rugi`} tone={k.profit < 0 ? 'bad' : 'good'} href={route('hauling.reports.show', { report: 'laba-truk', ...inPeriod })}
            change={compare && <Change now={k.profit} before={compare.profit} money />} />
          <Stat label="Solar vs standar" value={pct(k.fuelVariance)} note={`${num(k.fuelLiters)} L diklaim`} tone={k.fuelVariance > tolerance ? 'bad' : 'good'} href={route('hauling.fuel-claims.index', { tab: 'all', ...inPeriod })} />
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <TruckProblems trucks={trucks} tolerance={tolerance} query={inPeriod} />
          {compare && <span className="text-xs text-muted-foreground">Perubahan dibanding {compare.label}</span>}
        </div>
      <div className="grid gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader>
            <CardTitle>Rit per {unit}</CardTitle>
            <CardDescription>
              {num(total('trips'))} rit · {num(total('t'))} ton · rata-rata {num(total('t') / Math.max(1, total('trips')), 1)} ton/rit ·
              {' '}{points.filter(d => d.trips === 0).length} {unit} tanpa rit. Klik {unit} untuk ritasenya.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="h-60 w-full">
              <ComposedChart data={points} className="cursor-pointer" onClick={e => {
                const d = points.find(x => x.label === e?.activeLabel)
                if (d) router.visit(route('hauling.trips.index', { tab: 'done', view: 'range', from: d.from, to: d.to }))
              }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={12} />
                <YAxis tickLine={false} axisLine={false} width={28} allowDecimals={false} />
                <ChartTooltip content={<ChartTooltipContent
                  labelFormatter={(_, p) => { const d = p?.[0]?.payload; return d ? `${d.label} · ${num(d.t, 1)} ton · ${rp(d.income)}` : '' }}
                  formatter={(v, name) => <><span className="text-muted-foreground">{chartConfig[name as 'trips' | 'avg']?.label}</span><span className="ml-auto font-medium tabular-nums">{num(Number(v), name === 'avg' ? 1 : 0)}</span></>} />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="trips" fill="var(--color-trips)" radius={4} />
                {chart.by === 'day' && <Line dataKey="avg" type="monotone" stroke="var(--color-avg)" strokeWidth={2} dot={false} />}
              </ComposedChart>
            </ChartContainer>
          </CardContent>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Hari truk</CardTitle>
            <CardDescription>Semua truk × semua hari yang sudah lewat: jalan (ada rit selesai), di bengkel, atau nganggur.</CardDescription>
          </CardHeader>
          <CardContent><FleetDays days={fleetDays} /></CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Okupansi dan laba per truk</CardTitle>
          <CardDescription>Okupansi = hari dengan rit selesai ÷ semua hari, seperti Laba per Truk. Klik truk untuk ceritanya.</CardDescription>
        </CardHeader>
        <CardContent><FleetGrid rows={fleet} query={inPeriod} /></CardContent>
      </Card>
      </Section>
      <FetchedAt />
    </AppLayout>
  )
}
