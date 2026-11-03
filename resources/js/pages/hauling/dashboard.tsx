import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts'
import { Link, router } from '@inertiajs/react'
import { useState } from 'react'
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

type Activity = { kind: string; doc: string; detail: string; who: string | null; href: string; day: string; time: string; ago: string }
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

function Stat({ label, value, note, tone, href }: { label: string; value: string; note?: string; tone?: 'good' | 'bad' | 'warn'; href: string }) {
  return (
    <Link href={href} className="group">
      <Card size="sm" className="h-full transition-colors group-hover:bg-muted/50">
        <CardHeader>
          <CardDescription className="flex items-center justify-between text-xs font-medium tracking-wide uppercase">
            {label} <ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
          </CardDescription>
          <div className="text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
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
 * Aktivitas terbaru (user, 2026-11-03): a table by day with the kind (colour-coded, the legend above explains it and
 * filters on click), the document, what it was and who did it.
 */
function ActivityFeed({ items }: { items: Activity[] }) {
  const [only, setOnly] = useState<string | null>(null)
  const shown = items.filter(a => !only || a.kind === only).slice(0, 10)
  const days = shown.reduce<[string, Activity[]][]>((g, a) => (g.at(-1)?.[0] === a.day ? g.at(-1)![1].push(a) : g.push([a.day, [a]]), g), [])
  return (
    <Card className="gap-0 pb-0">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2"><History className="size-4" /> Aktivitas terbaru</CardTitle>
        <CardDescription>Yang terakhir dicatat admin dan kepala. Klik jenis untuk menyaring.</CardDescription>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {Object.keys(KIND).map(k => (
            <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly(only === k ? null : k)}
              className={cn('rounded-md ring-offset-2 transition', only === k ? 'ring-2 ring-foreground' : only && 'opacity-40 hover:opacity-100')}>
              <KindBadge kind={k} />
            </button>
          ))}
        </div>
      </CardHeader>
      <Table>
        <TableHeader className="bg-muted/50"><TableRow>
          <TableHead className="w-20 pl-6">Waktu</TableHead><TableHead className="w-36">Jenis</TableHead><TableHead>Dokumen</TableHead>
          <TableHead>Keterangan</TableHead><TableHead className="pr-6">Oleh</TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {shown.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">{items.length ? 'Tidak ada aktivitas jenis ini.' : 'Belum ada aktivitas.'}</TableCell></TableRow>}
          {days.map(([day, list]) => [
            <TableRow key={day} className="hover:bg-transparent"><TableCell colSpan={5} className="bg-muted/30 pl-6 text-xs font-medium tracking-wide text-muted-foreground uppercase">{day}</TableCell></TableRow>,
            ...list.map((a, i) => (
              <TableRow key={`${day}-${i}`} className="cursor-pointer" onClick={() => router.visit(a.href)}>
                <TableCell className="pl-6 text-muted-foreground tabular-nums" title={a.ago}>{a.time}</TableCell>
                <TableCell><KindBadge kind={a.kind} /></TableCell>
                <TableCell><Link href={a.href} className={cn('font-medium text-primary hover:underline', a.kind === 'batal' && 'line-through')} onClick={e => e.stopPropagation()}>{a.doc}</Link></TableCell>
                <TableCell className="text-muted-foreground">{a.detail}</TableCell>
                <TableCell className="pr-6">{a.who ?? <span className="text-muted-foreground">tidak tercatat</span>}</TableCell>
              </TableRow>
            )),
          ])}
        </TableBody>
      </Table>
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
        {/* the counts stacked beside the feed: together about as tall as it, so nothing is left blank */}
        <div className="grid items-start gap-5 lg:grid-cols-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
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
          <Stat label="Ritase" value={num(k.trips)} note={`${num(k.tonnes)} ton · ${k.trucks} truk`} href={route('hauling.trips.index', { tab: 'done', ...inPeriod })} />
          <Stat label="Pendapatan" value={jt(k.income)} note="per truk di Laba per Truk" href={route('hauling.reports.show', { report: 'laba-truk', ...inPeriod })} />
          <Stat label="Laba truk" value={jt(k.profit)} note={`${k.lossTrucks} truk rugi`} tone={k.profit < 0 ? 'bad' : 'good'} href={route('hauling.reports.show', { report: 'laba-truk', ...inPeriod })} />
          <Stat label="Solar vs standar" value={pct(k.fuelVariance)} note={`${num(k.fuelLiters)} L diklaim`} tone={k.fuelVariance > tolerance ? 'bad' : 'good'} href={route('hauling.fuel-claims.index', { tab: 'all', ...inPeriod })} />
        </div>
        <TruckProblems trucks={trucks} tolerance={tolerance} query={inPeriod} />
      <Card>
        <CardHeader>
          <CardTitle>Tonase & ritase per {unit}</CardTitle>
          <CardDescription>
            {num(total('trips'))} ritase · {num(total('t'))} ton · rata-rata {num(total('t') / Math.max(1, total('trips')), 1)} ton/ritase ·
            {' '}{points.filter(d => d.trips === 0).length} {unit} tanpa ritase
          </CardDescription>
          {compare && (
            <div className="mt-2 grid grid-cols-2 gap-3 rounded-lg bg-muted/50 p-3 sm:grid-cols-4">
              {([['Ritase', num(k.trips), k.trips, compare.trips], ['Tonase', `${num(k.tonnes)} t`, k.tonnes, compare.tonnes],
                ['Pendapatan', jt(k.income), k.income, compare.income], ['Laba truk', jt(k.profit), k.profit, compare.profit]] as const).map(([label, shown, now, before]) => (
                <div key={label}>
                  <div className="text-xs text-muted-foreground">{label}</div>
                  <div className="flex flex-wrap items-baseline gap-x-2"><span className="font-semibold tabular-nums">{shown}</span><Change now={now} before={before} money={label === 'Laba truk'} /></div>
                </div>
              ))}
              <div className="col-span-full text-xs text-muted-foreground">dibanding {compare.label}</div>
            </div>
          )}
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-64 w-full">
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
