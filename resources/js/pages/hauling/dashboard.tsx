import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts'
import { type DayDetail, type FleetDay, FleetDays } from '../owner/visuals'
import { DriverBoard, type DriverRow, FuelChart, type FuelTruck, MoneyFlow, type Money, RouteChart, type RouteIncome, TruckProfitChart, type TruckProfitData } from './dashboard-charts'
import { Link, router } from '@inertiajs/react'
import type { ReactNode } from 'react'
import { Banknote, Fuel, TrendingUp, Truck } from 'lucide-react'
import { Change } from '@/components/change'
import { Kpi } from '@/components/kpi'
import { FetchedAt } from '@/components/fetched-at'
import AppLayout from '@/layouts/app-layout'
import { Section } from '@/components/dash-section'
import { Panel } from '@/components/panel'
import { type TruckRow, TruckProblems, TruckStatusSummary } from './truck-status'
import { type Activity, ActivityFeed } from './activity-feed'
import { type Todo, Worklist } from './worklist'
import { type PeriodChoice, PeriodPicker, type ScopeValue } from '@/components/period-picker'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { ago, jt, num, pct, rp, today } from '@/lib/format'
import { cn } from '@/lib/utils'

type Point = { label: string; from: string; to: string; t: number; trips: number; income: number }
type Props = {
  scope: ScopeValue
  periods: PeriodChoice[]
  kpis: { trips: number; tonnes: number; trucks: number; income: number; /** null without the reports ability */ profit: number | null; lossTrucks: number; fuelVariance: number; fuelLiters: number
    openTrips: number; openOldest: string | null; /* ISO */ openLate: number; pendingClaims: number; pendingAmount: number; pendingOver: number; pendingOldest: string | null
    receivable: number; receivableCustomers: number; overdue: number; overdueInvoices: number; todo: Todo }
  chart: { by: 'day' | 'month'; points: Point[] }
  money: Money | null
  routes: RouteIncome[]
  drivers: { total: number; avgTrips: number; top: DriverRow[] }
  fuelByTruck: FuelTruck[]
  truckProfit: TruckProfitData | null
  activity: Activity[]
  /** the same totals just before (previous period or an equally long range); null for all time or nothing before */
  compare: { label: string; trips: number; tonnes: number; income: number; profit: number | null } | null
  trucks: TruckRow[]
  tolerance: number
  fleetDays: FleetDay[]
  dayDetail: Record<string, DayDetail>
}

const Stat = Kpi

const chartConfig = {
  trips: { label: 'Rit', color: '#7dd3fc' },
  t: { label: 'Ton', color: '#0369a1' },
} satisfies ChartConfig

export default function Dashboard({ scope, periods, kpis: k, chart, money, routes, drivers, fuelByTruck, truckProfit, compare, activity, trucks, tolerance, fleetDays, dayDetail }: Props) {
  const inPeriod = scope.view === 'period' && scope.period ? { period: scope.period } : {} // list pages filter by period only
  // bars of rit with the tonnes as a line on its own axis, as on Ringkasan (user, 2026-11-27: the 7-day average was confusing)
  // today is not over: its trips are not in yet, so it would read as a dip to nothing
  const points = chart.by === 'day' ? chart.points.filter(d => d.from !== today()) : chart.points
  const total = (key: 't' | 'trips') => points.reduce((s, d) => s + d[key], 0)
  const unit = chart.by === 'month' ? 'bulan' : 'hari'

  return (
    <AppLayout title="Dasbor" hideTitle>
      <Section title="Saat ini" live note="Tidak tergantung periode.">
        {/* the counts as one slim strip, then what to act on as named items beside the feed (user, 2026-11-27: the tiles said too little for their size) */}
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
          {[
            ['Surat tugas berjalan', num(k.openTrips), k.openOldest ? `terlama ${ago(k.openOldest)}` : 'tidak ada', route('hauling.trips.index', { tab: 'open' })],
            ['Klaim solar menunggu', num(k.pendingClaims), k.pendingClaims ? `${jt(k.pendingAmount)} · terlama ${k.pendingOldest}` : 'tidak ada', route('hauling.fuel-claims.index', { tab: 'pending' })],
            ['Piutang pelanggan', jt(k.receivable), `${k.receivableCustomers} pelanggan`, route('hauling.invoices.index', { status: 'open' })],
          ].map(([label, value, note, href]) => (
            <Link key={label} href={href} className="group grid gap-0.5">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase group-hover:text-foreground">{label}</span>
              <span className="flex items-baseline gap-2"><span className="text-xl font-semibold tracking-tight tabular-nums">{value}</span><span className="text-xs text-muted-foreground">{note}</span></span>
            </Link>
          ))}
          <div className="ml-auto"><TruckStatusSummary trucks={trucks} query={inPeriod} /></div>
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <div className="lg:col-span-3"><Worklist todo={k.todo} trucks={trucks} counts={{ late: k.openLate, over: k.pendingOver, overdue: k.overdueInvoices }} /></div>
          <div className="lg:col-span-2"><ActivityFeed items={activity} rows={6} all={route('hauling.activity')} /></div>
        </div>
      </Section>

      <Section title="Periode" action={<PeriodPicker value={scope} periods={periods} onPick={q => router.get(location.pathname, q, { preserveScroll: true, preserveState: true })} />}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat icon={Truck} label="Ritase" value={num(k.trips)} note={`${num(k.tonnes)} ton · ${k.trucks} truk`} href={route('hauling.trips.index', { tab: 'done', ...inPeriod })}
            change={compare && <Change now={k.trips} before={compare.trips} />} />
          <Stat icon={Banknote} label="Pendapatan" value={jt(k.income)} note={`${num(k.income / Math.max(1, k.trips) / 1e6, 1)} jt per rit · per truk di Kinerja Truk`} href={route('hauling.trucks.status', { ...inPeriod, tampil: 'laba' })}
            change={compare && <Change now={k.income} before={compare.income} />} />
          {k.profit !== null && <Stat icon={TrendingUp} label="Laba truk" value={jt(k.profit)} note={`${pct(k.income ? k.profit / k.income : 0, 0, false)} dari pendapatan`} tone={k.profit < 0 ? 'bad' : 'good'} href={route('hauling.trucks.status', { ...inPeriod, tampil: 'laba' })}
            change={compare?.profit != null && <Change now={k.profit} before={compare.profit} money />} />}
          <Stat icon={Fuel} label="Solar vs standar" value={pct(k.fuelVariance)} note={`${num(k.fuelLiters)} L diklaim`} tone={k.fuelVariance > tolerance ? 'bad' : 'good'} href={route('hauling.fuel-claims.index', { tab: 'all', ...inPeriod })} />
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <TruckProblems trucks={trucks} tolerance={tolerance} query={inPeriod} />
          {compare && <span className="text-xs text-muted-foreground">Perubahan dibanding {compare.label}</span>}
        </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <Panel className="xl:col-span-3" title={`Rit dan tonase per ${unit}`} href={route('hauling.trips.index', { tab: 'done', ...inPeriod })}
          explain={`Rit selesai (batang, sumbu kiri) dan tonase yang diangkut (garis, sumbu kanan) tiap ${unit}. Rata-rata ${num(total('t') / Math.max(1, total('trips')), 1)} ton/rit · ${points.filter(d => d.trips === 0).length} ${unit} tanpa rit. Klik sebuah batang untuk melihat surat tugasnya.`}>
          <div className="flex h-full flex-col gap-3">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
              <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
                <span className="flex items-baseline gap-1.5"><span className="text-3xl font-semibold tracking-tight tabular-nums">{num(total('trips'))}</span><span className="text-sm text-muted-foreground">rit</span></span>
                <span className="flex items-baseline gap-1.5"><span className="text-3xl font-semibold tracking-tight tabular-nums text-muted-foreground">{num(total('t'), 0)}</span><span className="text-sm text-muted-foreground">ton</span></span>
              </div>
              <span className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm" style={{ backgroundColor: chartConfig.trips.color }} />Rit</span>
                <span className="flex items-center gap-1"><span className="h-0.5 w-3 rounded" style={{ backgroundColor: chartConfig.t.color }} />Ton</span>
              </span>
            </div>
            <ChartContainer config={chartConfig} className="aspect-auto min-h-52 w-full flex-1">
              <ComposedChart data={points} className="cursor-pointer" onClick={e => {
                const d = points.find(x => x.label === e?.activeLabel)
                if (d) router.visit(route('hauling.trips.index', { tab: 'done', view: 'range', from: d.from, to: d.to }))
              }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} fontSize={11} />
                <YAxis yAxisId="trips" tickLine={false} axisLine={false} width={28} allowDecimals={false} fontSize={11} />
                <YAxis yAxisId="t" orientation="right" tickLine={false} axisLine={false} width={36} allowDecimals={false} fontSize={11} />
                <ChartTooltip content={<ChartTooltipContent
                  labelFormatter={(_, p) => { const d = p?.[0]?.payload; return d ? `${d.label} · ${rp(d.income)}` : '' }}
                  formatter={(v, name) => <><span className="text-muted-foreground">{chartConfig[name as 'trips' | 't']?.label}</span><span className="ml-auto font-medium tabular-nums">{num(Number(v), name === 't' ? 1 : 0)}</span></>} />} />
                <Bar yAxisId="trips" dataKey="trips" fill="var(--color-trips)" radius={[4, 4, 0, 0]} />
                <Line yAxisId="t" dataKey="t" type="monotone" stroke="var(--color-t)" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ChartContainer>
          </div>
        </Panel>
        <Panel className="xl:col-span-2" title="Truk jalan per hari" href={route('hauling.trucks.status', inPeriod)}
          explain="Semua truk × semua hari yang sudah lewat di periode ini. Berapa dari armada yang kerja tiap hari: angka di tanggal = berapa truk berbeda yang jalan (makin pekat makin banyak), titik oranye = ada truk di bengkel hari itu; – = tidak ada yang jalan. Arahkan ke tanggal untuk rit dan rinciannya. Jalan = ada ritase selesai hari itu; bengkel = work order masih terbuka; sisanya nganggur."><FleetDays days={fleetDays} detail={dayDetail} /></Panel>
      </div>
      {truckProfit && money && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
          <div className="xl:col-span-3"><TruckProfitChart data={truckProfit} href={id => route('hauling.trucks.show', { truck: id, ...inPeriod })} detail={route('hauling.trucks.status', { ...inPeriod, tampil: 'laba' })} /></div>
          <div className="xl:col-span-2"><MoneyFlow money={money} href={route('hauling.trucks.status', { ...inPeriod, tampil: 'laba' })} /></div>
        </div>
      )}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <RouteChart rows={routes} detail={route('hauling.reports.show', { report: 'rute', ...inPeriod })} href={id => route('hauling.routes.show', id)} />
        <DriverBoard drivers={drivers} query={inPeriod} detail={route('hauling.reports.show', { report: 'sopir', ...inPeriod })} />
        <FuelChart rows={fuelByTruck} tolerance={tolerance} detail={route('hauling.fuel-claims.index', { tab: 'all', ...inPeriod })} href={truck => route('hauling.fuel-claims.index', { tab: 'all', q: truck })} />
      </div>
      </Section>
      <FetchedAt />
    </AppLayout>
  )
}
