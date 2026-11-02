import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts'
import { Link, router } from '@inertiajs/react'
import { ArrowRight, Fuel } from 'lucide-react'
import AppLayout from '@/layouts/app-layout'
import { ClaimVariance } from './claim-variance'
import { type TruckRow, TruckStatusSummary } from './truck-status'
import { InfoTip } from '@/components/info-tip'
import { type PeriodChoice, PeriodPicker, type ScopeValue } from '@/components/period-picker'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'

type Point = { label: string; t: number; trips: number; income: number }
type Props = {
  scope: ScopeValue
  periods: PeriodChoice[]
  kpis: { trips: number; tonnes: number; trucks: number; income: number; profit: number; lossTrucks: number; fuelVariance: number; fuelLiters: number; openTrips: number; pendingClaims: number; receivable: number }
  chart: { by: 'day' | 'month'; points: Point[] }
  pendingClaims: { id: number; date: string; truck: string; driver: string; variance: number; over: boolean; amount: number; liters: number; standard: number; trips: number }[]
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

export default function Dashboard({ scope, periods, kpis: k, chart, compare, pendingClaims, trucks, tolerance }: Props) {
  const inPeriod = scope.view === 'period' && scope.period ? { period: scope.period } : {} // list pages filter by period only
  const points = chart.points
  const total = (key: 't' | 'trips') => points.reduce((s, d) => s + d[key], 0)
  const unit = chart.by === 'month' ? 'bulan' : 'hari'

  return (
    <AppLayout title="Dasbor" actions={<PeriodPicker value={scope} periods={periods} onPick={q => router.get(location.pathname, q, { preserveScroll: true, preserveState: true })} />}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Ritase" value={num(k.trips)} note={`${num(k.tonnes)} ton · ${k.trucks} truk`} href={route('hauling.trips.index', { tab: 'done', ...inPeriod })} />
        <Stat label="Pendapatan" value={jt(k.income)} note="per truk di Laba per Truk" href={route('hauling.reports.show', { report: 'laba-truk', ...inPeriod })} />
        <Stat label="Laba truk" value={jt(k.profit)} note={`${k.lossTrucks} truk rugi`} tone={k.profit < 0 ? 'bad' : 'good'} href={route('hauling.reports.show', { report: 'laba-truk', ...inPeriod })} />
        <Stat label="Solar vs standar" value={pct(k.fuelVariance)} note={`${num(k.fuelLiters)} L diklaim`} tone={k.fuelVariance > tolerance ? 'bad' : 'good'} href={route('hauling.fuel-claims.index', { tab: 'all', ...inPeriod })} />
      </div>

      <div className="grid gap-2">
        <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Saat ini · tidak tergantung periode</div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Surat tugas berjalan" value={num(k.openTrips)} note="belum isi timbangan" tone={k.openTrips ? 'warn' : undefined} href={route('hauling.trips.index', { tab: 'open' })} />
          <Stat label="Klaim solar menunggu" value={num(k.pendingClaims)} note="belum disetujui / dipotong" tone={k.pendingClaims ? 'warn' : undefined} href={route('hauling.fuel-claims.index', { tab: 'pending' })} />
          <Stat label="Piutang pelanggan" value={jt(k.receivable)} note="tagihan belum lunas" href={route('hauling.invoices.index', { status: 'open' })} />
        </div>
      </div>

      <TruckStatusSummary trucks={trucks} tolerance={tolerance} query={scope.view === 'period' ? inPeriod : {}} scope={scope.view === 'period' ? 'periode ini' : scope.view === 'all' ? 'semua waktu' : 'rentang ini'} />

      <div className="grid gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-3">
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

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Fuel className="size-4" /> Klaim solar menunggu
              <InfoTip>Saat ini, tidak tergantung periode. Solar yang diklaim sopir dibanding standar liter rutenya, menunggu disetujui atau dipotong dari slip sopir. Paling jauh di atas standar lebih dulu.</InfoTip>
            </CardTitle>
            <CardAction><Button variant="ghost" size="sm" render={<Link href={route('hauling.fuel-claims.index', { tab: 'pending' })} />}>Semua <ArrowRight /></Button></CardAction>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader><TableRow>
                <TableHead className="pl-6">Tanggal</TableHead><TableHead>Truk</TableHead><TableHead>Sopir</TableHead>
                <TableHead>Selisih</TableHead><TableHead className="pr-6 text-right">Nilai</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {pendingClaims.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">Tidak ada klaim menunggu.</TableCell></TableRow>}
                {pendingClaims.map(c => (
                  <TableRow key={c.id}>
                    <TableCell className="pl-6">{c.date}</TableCell>
                    <TableCell className="font-medium">{c.truck}</TableCell>
                    <TableCell className="max-w-32 truncate">{c.driver}</TableCell>
                    <TableCell><ClaimVariance claimId={c.id} variance={c.variance} over={c.over} liters={c.liters} standard={c.standard} trips={c.trips} /></TableCell>
                    <TableCell className="pr-6 text-right tabular-nums">{rp(c.amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  )
}
