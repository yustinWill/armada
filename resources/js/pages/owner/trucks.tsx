import { usePage } from '@inertiajs/react'
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from 'recharts'
import { InfoTip } from '@/components/info-tip'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { type Col, type OwnerProps, OwnerLayout, ReportTable, Signed } from './parts'

type Lifetime = { truck_id: number; truck: string; own: boolean; partner: string | null; profits: Record<string, number>; lifetime: number; trend: number | null }
type Row = {
  truck_id: number; truck: string; own: boolean; partner: string | null; trips: number; tonnes: number; income: number; wages: number; fuel: number
  workshop: number; other: number; leasing: number; profit: number; occupancy: number; fuel_variance: number; carried: number; lifetime: Lifetime | null
  per_trip: number | null; per_ton: number | null
}
type Job = { number: string; since: string; total: number }
type Props = { rows: Row[]; lifetime: Lifetime[]; periodCodes: string[]; idle: { code: string; partner: string | null; leasing: number }[]; tolerance: number; inWorkshop: Record<string, Job> }

const Trend = ({ v }: { v: number | null }) => v === null ? <span className="text-muted-foreground">–</span> : <span className={cn('tabular-nums whitespace-nowrap', v < 0 ? 'text-red-600' : 'text-emerald-600')}>{v < 0 ? '▼' : '▲'} {jt(Math.abs(v))}</span>
// a full page load: the truck page is Hauling's, and Ziggy's company default only refreshes on one
const Truck = ({ r }: { r: { truck_id: number; truck: string; partner: string | null } }) => <span className="font-medium whitespace-nowrap"><a href={route('hauling.trucks.show', { company: 'HL', truck: r.truck_id })} className="text-primary hover:underline">{r.truck}</a> {r.partner && <Badge variant="secondary">{r.partner}</Badge>}</span>
const chartConfig = { profit: { label: 'Laba', color: '#2563eb' } } satisfies ChartConfig

/** A truck in the workshop now: its repair is not in its profit yet (user, 2026-10-31). */
const InWorkshop = ({ job }: { job?: Job }) => job && (
  <span className="ml-1 inline-flex items-center gap-1 whitespace-nowrap">
    <Badge variant="outline" className="border-amber-300 text-amber-700 dark:text-amber-300">di bengkel</Badge>
    <InfoTip label="Biaya bengkel belum ditagih">{job.number} sejak {job.since}{job.total > 0 ? `, ${rp(job.total)} sejauh ini` : ''}. Biayanya belum masuk laba truk ini: masuk setelah work order selesai dan ditagih ke Hauling.</InfoTip>
  </span>
)

export default function OwnerTrucks({ rows: raw, lifetime, periodCodes, idle, tolerance, inWorkshop }: Props) {
  // per rit and per ton: compares a busy truck with a quiet one
  const rows = raw.map(r => ({ ...r, per_trip: r.trips ? Math.round(r.profit / r.trips) : null, per_ton: r.tonnes ? Math.round(r.profit / r.tonnes) : null }))
  const { periods } = usePage<OwnerProps>().props
  const name = (code: string) => String(periods.find(p => p.value === code)?.label ?? code).split(' · ')[0]
  const money = (key: keyof Row, label: string): Col<Row> => ({ key, label, num: true, total: true, cell: r => rp(r[key] as number) })
  const cols: Col<Row>[] = [
    { key: 'truck', label: 'Truk', cell: r => <><Truck r={r} />{r.trips === 0 && <Badge variant="outline" className="ml-1">tidak jalan</Badge>}<InWorkshop job={inWorkshop[r.truck]} /></> },
    { key: 'trips', label: 'Rit', num: true, total: n => num(n) },
    { key: 'tonnes', label: 'Ton', num: true, total: n => num(n, 1), cell: r => num(r.tonnes, 1) },
    money('income', 'Pendapatan'), money('wages', 'Upah'), money('fuel', 'Solar'), money('workshop', 'Bengkel'), money('other', 'Lain'), money('leasing', 'Leasing'),
    { key: 'profit', label: 'Laba', num: true, total: true, cell: r => <Signed v={r.profit} /> },
    { key: 'per_trip', label: 'Laba/rit', num: true, cell: r => r.per_trip === null ? '–' : <Signed v={r.per_trip} /> },
    { key: 'per_ton', label: 'Laba/ton', num: true, cell: r => r.per_ton === null ? '–' : <Signed v={r.per_ton} /> },
    { key: 'occupancy', label: 'Okupansi', num: true, cell: r => pct(r.occupancy, 0, false) },
    { key: 'fuel_variance', label: 'Solar vs std', num: true, cell: r => <span className={cn(r.fuel_variance > tolerance && 'font-medium text-amber-600')}>{pct(r.fuel_variance, 1)}</span> },
  ]
  const lifeCols: Col<Lifetime>[] = [
    { key: 'truck', label: 'Truk', cell: r => <Truck r={r} /> },
    ...periodCodes.map(code => ({ key: code, label: name(code), num: true, cell: (r: Lifetime) => <Signed v={r.profits[code]} /> })),
    { key: 'lifetime', label: 'Seumur hidup', num: true, total: true, cell: r => <Signed v={r.lifetime} /> },
    { key: 'trend', label: 'Tren', num: true, cell: r => <Trend v={r.trend} /> },
  ]
  const chart = [...rows].sort((a, b) => a.profit - b.profit).map(r => ({ truck: r.truck, profit: Math.round(r.profit) }))

  return (
    <OwnerLayout title="Laba per Truk" active="Hauling" description="Pendapatan − upah sopir − solar − bengkel − biaya lain − leasing. Truk mitra: labanya milik mitra lewat settlement.">
      <Card>
        <CardHeader><CardTitle>Laba per truk</CardTitle><CardDescription>Periode terpilih, dari yang paling rugi</CardDescription></CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-72 w-full">
            <BarChart data={chart}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="truck" tickLine={false} axisLine={false} interval={0} angle={-40} textAnchor="end" height={50} fontSize={11} />
              <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={v => num(v / 1e6) + ' jt'} />
              <ChartTooltip content={<ChartTooltipContent formatter={v => rp(Number(v))} />} />
              <Bar dataKey="profit" radius={3}>{chart.map(c => <Cell key={c.truck} fill={c.profit < 0 ? '#dc2626' : 'var(--color-profit)'} />)}</Bar>
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>

      <ReportTable cols={cols} rows={rows} search="Cari truk, mitra…" empty="Tidak ada ritase di periode ini." />
      {idle.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Truk mitra tanpa ritase di periode ini (leasingnya belum dihitung di sini): {idle.map(t => t.code + (t.leasing ? ` (leasing ${rp(t.leasing)})` : '') + (inWorkshop[t.code] ? ', di bengkel' : '')).join('; ')}.
        </p>
      )}

      <div>
        <h2 className="text-lg font-semibold">Seumur hidup</h2>
        <p className="text-sm text-muted-foreground">Laba tiap periode sejak data ada. Tren = periode selesai terakhir dibanding sebelumnya; periode yang masih berjalan belum dihitung.</p>
      </div>
      <ReportTable cols={lifeCols} rows={lifetime} search="Cari truk, mitra…" />
    </OwnerLayout>
  )
}
