import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts'
import { Link, router } from '@inertiajs/react'
import { type ReactNode, useState } from 'react'
import { ArrowRight, Ban, Check, Fuel, Gauge, History, type LucideIcon, MapPinCheck, Scissors, Truck } from 'lucide-react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { Section } from '@/components/dash-section'
import { type TruckRow, TruckProblems, TruckStatusSummary } from './truck-status'
import { type PeriodChoice, PeriodPicker, type ScopeValue } from '@/components/period-picker'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'

type Activity = { kind: string; doc: string; detail: string; who: string | null; href: string; day: string; time: string; when: string; ago: string }
type Point = { label: string; t: number; trips: number; income: number }
type Props = {
  scope: ScopeValue
  periods: PeriodChoice[]
  kpis: { trips: number; tonnes: number; trucks: number; income: number; profit: number; lossTrucks: number; fuelVariance: number; fuelLiters: number; openTrips: number; pendingClaims: number; receivable: number }
  chart: { by: 'day' | 'month'; points: Point[] }
  activity: Activity[]
  /** the same totals just before (previous period or an equally long range); null for all time or nothing before */
  compare: { label: string; trips: number; tonnes: number; income: number; profit: number } | null
  trucks: TruckRow[]
  tolerance: number
}

function Stat({ label, value, note, tone, href, change }: { label: string; value: string; note?: string; tone?: 'good' | 'bad' | 'warn'; href: string; change?: ReactNode }) {
  return (
    <Link href={href} className="group">
      <Card size="sm" className="h-full transition-colors group-hover:bg-muted/50">
        <CardHeader>
          <CardDescription className="flex items-center justify-between text-xs font-medium tracking-wide uppercase">
            {label} <ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
          </CardDescription>
          <div className="flex flex-wrap items-baseline gap-x-2"><span className="text-2xl font-semibold tracking-tight tabular-nums">{value}</span>{change}</div>
          {note && <p className={cn('text-xs', { good: 'text-emerald-600', bad: 'text-red-600', warn: 'text-amber-600' }[tone ?? 'good'] ?? '', !tone && 'text-muted-foreground')}>{note}</p>}
        </CardHeader>
      </Card>
    </Link>
  )
}

const chartConfig = {
  t: { label: 'Ton', color: '#2563eb' },
  trips: { label: 'Ritase', color: '#f59e0b' },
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


/** Each kind of event: its label, icon and colour (the legend says which is which). */
const KIND: Record<string, [string, LucideIcon, string]> = {
  berangkat: ['Berangkat', Truck, 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300'],
  tiba: ['Tiba', MapPinCheck, 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'],
  batal: ['Batal', Ban, 'bg-zinc-200 text-zinc-700 dark:bg-zinc-500/20 dark:text-zinc-300'],
  klaim: ['Klaim solar', Fuel, 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'],
  setuju: ['Disetujui', Check, 'bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300'],
  potong: ['Dipotong', Scissors, 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300'],
  cek: ['Cek tangki', Gauge, 'bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300'],
}

const KindBadge = ({ kind }: { kind: string }) => {
  const [label, Icon, tone] = KIND[kind] ?? [kind, History, 'bg-muted text-muted-foreground']
  return <span className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', tone)}><Icon className="size-3.5" /> {label}</span>
}

/**
 * Aktivitas terbaru (user, 2026-11-03): one line per event (time, colour-coded kind, document, truck/driver, who); the
 * legend in the title bar explains the colours and filters on click.
 */
function ActivityFeed({ items, rows = 6 }: { items: Activity[]; rows?: number }) {
  const [only, setOnly] = useState<string | null>(null)
  const shown = items.filter(a => !only || a.kind === only).slice(0, rows)
  return (
    <Card size="sm" className="h-full gap-2">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="inline-flex items-center gap-2"><History className="size-4" /> Aktivitas terbaru</span>
          <span className="flex flex-wrap gap-1">
            {Object.keys(KIND).map(k => (
              <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly(only === k ? null : k)} title="Saring"
                className={cn('rounded-md ring-offset-1 transition', only === k ? 'ring-2 ring-foreground' : only && 'opacity-40 hover:opacity-100')}>
                <KindBadge kind={k} />
              </button>
            ))}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        {shown.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted-foreground">{items.length ? 'Tidak ada aktivitas jenis ini.' : 'Belum ada aktivitas.'}</p>}
        <ul className="divide-y">
          {shown.map((a, i) => (
            <li key={i}>
              <Link href={a.href} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-1.5 text-sm hover:bg-muted/50 sm:grid sm:grid-cols-[5.5rem_7.5rem_minmax(0,1fr)_auto]">
                <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums" title={a.ago}>{a.when}</span>
                <span><KindBadge kind={a.kind} /></span>
                <span className="order-last basis-full truncate sm:order-none sm:basis-auto"><b className={cn('font-medium', a.kind === 'batal' && 'line-through')}>{a.doc}</b> <span className="text-muted-foreground">· {a.detail}</span></span>
                <span className="ml-auto text-xs whitespace-nowrap text-muted-foreground sm:ml-0">{a.who ?? '–'}</span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

export default function Dashboard({ scope, periods, kpis: k, chart, compare, activity, trucks, tolerance }: Props) {
  const inPeriod = scope.view === 'period' && scope.period ? { period: scope.period } : {} // list pages filter by period only
  const points = chart.points
  const total = (key: 't' | 'trips') => points.reduce((s, d) => s + d[key], 0)
  const unit = chart.by === 'month' ? 'bulan' : 'hari'

  return (
    <AppLayout title="Dasbor">
      <Section title="Saat ini" live note="Tidak tergantung periode.">
        {/* the four counts 2×2, stretched to the feed's height: no blank on either side (user, 2026-11-03) */}
        <div className="grid gap-5 lg:grid-cols-5">
          <div className="grid grid-cols-2 gap-3 lg:col-span-2 lg:grid-rows-2">
            <Stat label="Surat tugas berjalan" value={num(k.openTrips)} note="menunggu tiba" tone={k.openTrips ? 'warn' : undefined} href={route('hauling.trips.index', { tab: 'open' })} />
            <Stat label="Klaim solar menunggu" value={num(k.pendingClaims)} note="belum disetujui / dipotong" tone={k.pendingClaims ? 'warn' : undefined} href={route('hauling.fuel-claims.index', { tab: 'pending' })} />
            <Stat label="Piutang pelanggan" value={jt(k.receivable)} note="tagihan belum lunas" href={route('hauling.invoices.index', { status: 'open' })} />
            <TruckStatusSummary trucks={trucks} query={inPeriod} />
          </div>
          <div className="lg:col-span-3"><ActivityFeed items={activity} /></div>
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
      <Card>
        <CardHeader>
          <CardTitle>Tonase & ritase per {unit}</CardTitle>
          <CardDescription>
            {num(total('trips'))} ritase · {num(total('t'))} ton · rata-rata {num(total('t') / Math.max(1, total('trips')), 1)} ton/ritase ·
            {' '}{points.filter(d => d.trips === 0).length} {unit} tanpa ritase
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-52 w-full">
            <ComposedChart data={points}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={12} />
              <YAxis yAxisId="t" tickLine={false} axisLine={false} width={36} />
              <YAxis yAxisId="trips" orientation="right" tickLine={false} axisLine={false} width={28} allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent
                labelFormatter={(_, p) => `${p?.[0]?.payload.label} · ${rp(p?.[0]?.payload.income ?? 0)}`}
                formatter={(v, name) => <><span className="text-muted-foreground">{chartConfig[name as 'trips' | 't']?.label}</span><span className="ml-auto font-medium tabular-nums">{num(Number(v), name === 't' ? 1 : 0)}</span></>} />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar yAxisId="t" dataKey="t" fill="var(--color-t)" radius={4} />
              <Line yAxisId="trips" dataKey="trips" type="monotone" stroke="var(--color-trips)" strokeWidth={2} dot={{ r: 2.5 }} />
            </ComposedChart>
          </ChartContainer>
        </CardContent>
      </Card>
      </Section>
    </AppLayout>
  )
}
