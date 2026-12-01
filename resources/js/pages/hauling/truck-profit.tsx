import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Search } from 'lucide-react'
import { Fragment, useState } from 'react'
import type { GridRow } from './fleet-grid'
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from 'recharts'
import { router } from '@inertiajs/react'
import { InfoTip } from '@/components/info-tip'
import { Panel } from '@/components/panel'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { type Col, ReportTable, Signed } from '../owner/parts'

type Lifetime = { truck_id: number; truck: string; own: boolean; partner: string | null; profits: Record<string, number>; lifetime: number; trend: number | null }
type Row = {
  truck_id: number; truck: string; own: boolean; partner: string | null; trips: number; tonnes: number; income: number; wages: number; fuel: number
  workshop: number; wsta: number; other: number; leasing: number; profit: number; occupancy: number; active_days: number
  fuel_variance: number; fuel_liters: number; standard_liters: number; carried: number; routes: RouteRow[]
}
// Lark's "Report Houling": what a truck earned on each route in the scope
type RouteRow = { route: string; trips: number; tonnes: number; income: number; wages: number }
type Trip = { id: number; number: string; date: string; route: string | null; tonnes: number; income: number; wage: number }
type Job = { number: string; since: string; total: number }
export type TruckProfitData = {
  rows: Row[]; fleet: GridRow[]; lifetime: Lifetime[]; lifeColumns: { code: string; name: string }[]
  inWorkshop: Record<string, Job>; tripsByTruck: Record<number, Trip[]>
}
type Props = TruckProfitData & { tolerance: number }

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

/** Money in the table in juta, red when below zero; the exact rupiah are in the drill-down and the Laba sum. */
const Jt = ({ v }: { v: number }) => <span className={cn('whitespace-nowrap', v < 0 && 'text-red-600')}>{jt(v)}</span>

const costs = (r: Row) => r.wages + r.fuel + r.workshop + r.other + r.leasing
const margin = (r: Row) => (r.income ? r.profit / r.income : null)
const perTrip = (r: Row) => (r.trips ? r.profit / r.trips : null)

/** The cost lines of a truck, each with its share of revenue and per rit (user, 2026-11-13: every number explains itself). */
function lines(r: Row) {
  return [
    ['Upah sopir', r.wages, `${num(r.trips)} rit`],
    ['Solar', r.fuel, r.standard_liters ? `${num(r.fuel_liters)} L diklaim, standar ${num(r.standard_liters)} L (${pct(r.fuel_variance, 1)})` : 'belum ada klaim'],
    ['Bengkel', r.workshop, r.wsta ? `${rp(r.wsta)} dari Bengkel WSTA, sisanya bengkel luar` : 'work order masuk setelah selesai dan ditagih'],
    ['Biaya lain', r.other, 'Biaya Lain truk ini di periode'],
    ['Leasing', r.leasing, r.leasing ? 'separuh leasing bulanan per periode, jalan atau tidak' : 'tidak ada leasing'],
  ] as const
}

/** Click Laba: the sum behind it, line by line. */
function ProfitSum({ r }: { r: Row }) {
  return (
    <Popover>
      <PopoverTrigger render={<button type="button" className="underline decoration-dotted underline-offset-2" aria-label={`Hitungan laba ${r.truck}`} />}><Jt v={r.profit} /></PopoverTrigger>
      <PopoverContent align="end" className="w-80 text-sm">
        <div className="mb-2 font-semibold">Laba {r.truck}</div>
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 tabular-nums">
          <dt>Pendapatan</dt><dd className="text-right">{rp(r.income)}</dd>
          {lines(r).map(([label, v]) => <Fragment key={label}><dt className="text-muted-foreground">− {label}</dt><dd className="text-right text-muted-foreground">{rp(v)}</dd></Fragment>)}
          <dt className="border-t pt-1 font-semibold">= Laba</dt><dd className="border-t pt-1 text-right font-semibold"><Signed v={r.profit} /></dd>
        </dl>
        {!r.own && <p className="mt-2 text-xs text-muted-foreground">Truk mitra: laba ini milik {r.partner} lewat settlement.</p>}
      </PopoverContent>
    </Popover>
  )
}

type SortKey = 'truck' | 'trips' | 'tonnes' | 'income' | 'costs' | 'profit' | 'margin' | 'per_trip' | 'occupancy' | 'fuel_variance'
const value = (r: Row, k: SortKey): number | string => ({
  truck: r.truck, trips: r.trips, tonnes: r.tonnes, income: r.income, costs: costs(r), profit: r.profit,
  margin: margin(r) ?? -Infinity, per_trip: perTrip(r) ?? -Infinity, occupancy: r.occupancy, fuel_variance: r.fuel_variance,
})[k]

function PeriodTable({ rows, tolerance, inWorkshop, tripsByTruck }: { rows: Row[]; tolerance: number; inWorkshop: Record<string, Job>; tripsByTruck: Props['tripsByTruck'] }) {
  const [owner, setOwner] = useState<'all' | 'own' | 'partner'>('all')
  const [lossOnly, setLossOnly] = useState(false)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'profit', dir: 1 })
  const [open, setOpen] = useState<Record<number, boolean>>({})
  const shown = rows
    .filter(r => owner === 'all' || (owner === 'own') === r.own)
    .filter(r => !lossOnly || r.profit < 0)
    .filter(r => !q.trim() || `${r.truck} ${r.partner ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => { const [x, y] = [value(a, sort.key), value(b, sort.key)]; return (x < y ? -1 : x > y ? 1 : 0) * sort.dir })
  const sum = (f: (r: Row) => number) => shown.reduce((n, r) => n + f(r), 0)
  const head = (key: SortKey, label: string, right = true) => (
    <TableHead className={cn(right && 'text-right')}>
      <button type="button" onClick={() => setSort(s => ({ key, dir: s.key === key ? (-s.dir as 1 | -1) : key === 'truck' ? 1 : -1 }))} className="inline-flex items-center gap-1 hover:text-foreground">
        {label}{sort.key === key && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
      </button>
    </TableHead>
  )
  const income = sum(r => r.income)
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex flex-wrap items-center gap-3 border-b p-3">
        <div className="relative"><Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" /><Input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari truk, mitra…" className="w-56 pl-8" aria-label="Cari" /></div>
        <Tabs value={owner} onValueChange={v => setOwner(v as typeof owner)}>
          <TabsList><TabsTrigger value="all">Semua</TabsTrigger><TabsTrigger value="own">Milik sendiri</TabsTrigger><TabsTrigger value="partner">Mitra</TabsTrigger></TabsList>
        </Tabs>
        <Label className="h-8 gap-2 font-normal"><Checkbox checked={lossOnly} onCheckedChange={v => setLossOnly(!!v)} /> Hanya yang rugi <span className="text-muted-foreground tabular-nums">{rows.filter(r => r.profit < 0).length}</span></Label>
      </div>
      <Table>
        <TableHeader className="bg-muted/50"><TableRow>
          <TableHead className="w-8 pl-3" />{head('truck', 'Truk', false)}{head('trips', 'Rit')}{head('tonnes', 'Ton')}{head('income', 'Pendapatan')}{head('costs', 'Biaya')}
          {head('profit', 'Laba')}{head('margin', 'Margin')}{head('per_trip', 'Laba/rit')}{head('occupancy', 'Okupansi')}{head('fuel_variance', 'Solar vs std')}
        </TableRow></TableHeader>
        <TableBody>
          {shown.length === 0 && <TableRow><TableCell colSpan={11} className="py-10 text-center text-muted-foreground">Tidak ada truk yang cocok.</TableCell></TableRow>}
          {shown.map(r => {
            const isOpen = !!open[r.truck_id], m = margin(r), pt = perTrip(r), trips = tripsByTruck[r.truck_id] ?? []
            return (
              <Fragment key={r.truck_id}>
                <TableRow className={cn(isOpen && 'bg-muted/40')}>
                  <TableCell className="pl-3"><button type="button" aria-expanded={isOpen} aria-label={`Rincian ${r.truck}`} onClick={() => setOpen(o => ({ ...o, [r.truck_id]: !isOpen }))} className="rounded p-0.5 hover:bg-foreground/10">{isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}</button></TableCell>
                  <TableCell><Truck r={r} />{r.trips === 0 && <Badge variant="outline" className="ml-1">tidak jalan</Badge>}<InWorkshop job={inWorkshop[r.truck]} /></TableCell>
                  <TableCell className="text-right tabular-nums">{num(r.trips)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(r.tonnes, 1)}</TableCell>
                  <TableCell className="text-right tabular-nums"><Jt v={r.income} /></TableCell>
                  <TableCell className="text-right tabular-nums"><Jt v={costs(r)} /></TableCell>
                  <TableCell className="text-right tabular-nums"><ProfitSum r={r} /></TableCell>
                  <TableCell className={cn('text-right tabular-nums', m !== null && m < 0 && 'text-red-600')}>{m === null ? '–' : pct(m, 0, false)}</TableCell>
                  <TableCell className="text-right tabular-nums">{pt === null ? '–' : <Signed v={Math.round(pt)} />}</TableCell>
                  <TableCell className="text-right tabular-nums">{pct(r.occupancy, 0, false)}<div className="text-xs text-muted-foreground">{num(r.active_days)} hari</div></TableCell>
                  <TableCell className={cn('pr-4 text-right tabular-nums', r.fuel_variance > tolerance && 'font-medium text-red-600')}>{r.standard_liters ? pct(r.fuel_variance, 1) : '–'}</TableCell>
                </TableRow>
                {isOpen && (
                  <TableRow className="bg-muted/20 hover:bg-muted/20">
                    <TableCell colSpan={11} className="p-0">
                      <div className="grid gap-8 px-12 py-4 xl:grid-cols-[auto_minmax(0,1fr)]">
                        <div className="grid content-start gap-6">
                        <section>
                          <h3 className="mb-2 text-sm font-semibold">Biaya</h3>
                          <table className="text-sm tabular-nums [&_td+td]:pl-6 [&_td+td]:whitespace-nowrap [&_th+th]:pl-6">
                            <thead className="text-xs text-muted-foreground"><tr><th className="text-left font-normal" /><th className="text-right font-normal">Rp</th><th className="text-right font-normal">dari pendapatan</th><th className="text-right font-normal">per rit</th></tr></thead>
                            <tbody>
                              {lines(r).map(([label, v, note]) => (
                                <tr key={label} className="align-top">
                                  <td className="py-1">{label}<div className="text-xs text-muted-foreground">{note}</div></td>
                                  <td className="py-1 text-right">{rp(v)}</td>
                                  <td className="py-1 text-right">{r.income ? pct(v / r.income, 0, false) : '–'}</td>
                                  <td className="py-1 text-right">{r.trips ? rp(Math.round(v / r.trips)) : '–'}</td>
                                </tr>
                              ))}
                              <tr className="border-t font-semibold"><td className="py-1">Total biaya</td><td className="py-1 text-right">{rp(costs(r))}</td><td className="py-1 text-right">{r.income ? pct(costs(r) / r.income, 0, false) : '–'}</td><td className="py-1 text-right">{r.trips ? rp(Math.round(costs(r) / r.trips)) : '–'}</td></tr>
                            </tbody>
                          </table>
                        </section>
                        {r.routes.length > 0 && (
                          <section>
                            <h3 className="mb-2 text-sm font-semibold">Rute</h3>
                            <table className="text-sm tabular-nums [&_td+td]:pl-6 [&_td+td]:whitespace-nowrap [&_th+th]:pl-6">
                              <thead className="text-xs text-muted-foreground"><tr><th className="text-left font-normal" /><th className="text-right font-normal">Rit</th><th className="text-right font-normal">Ton</th><th className="text-right font-normal">Pendapatan</th><th className="text-right font-normal">Upah</th></tr></thead>
                              <tbody>{r.routes.map(rt => (
                                <tr key={rt.route} className="align-top"><td className="py-1">{rt.route}</td><td className="py-1 text-right">{num(rt.trips)}</td><td className="py-1 text-right">{num(rt.tonnes, 1)}</td><td className="py-1 text-right">{rp(rt.income)}</td><td className="py-1 text-right">{rp(rt.wages)}</td></tr>
                              ))}</tbody>
                            </table>
                          </section>
                        )}
                        </div>
                        <section>
                          <h3 className="mb-2 text-sm font-semibold">Ritase ({num(trips.length)})</h3>
                          {trips.length === 0 ? <p className="text-sm text-muted-foreground">Tidak jalan di periode ini{r.leasing ? `; leasing ${rp(r.leasing)} tetap jadi biaya` : ''}.</p> : (
                            <div className="max-h-72 overflow-auto rounded-md border">
                              <table className="w-full text-sm tabular-nums">
                                <thead className="sticky top-0 bg-background text-xs text-muted-foreground"><tr><th className="px-2 py-1 text-left font-normal">Surat tugas</th><th className="px-2 py-1 text-left font-normal">Tgl</th><th className="px-2 py-1 text-left font-normal">Rute</th><th className="px-2 py-1 text-right font-normal">Ton</th><th className="px-2 py-1 text-right font-normal">Pendapatan</th><th className="px-2 py-1 text-right font-normal">Upah</th></tr></thead>
                                <tbody>{trips.map(t => (
                                  <tr key={t.id} className="border-t">
                                    <td className="px-2 py-1"><a href={route('hauling.trips.show', { company: 'HL', trip: t.id })} className="font-mono text-xs text-primary hover:underline">{t.number}</a></td>
                                    <td className="px-2 py-1">{t.date}</td><td className="px-2 py-1">{t.route ?? '–'}</td>
                                    <td className="px-2 py-1 text-right">{num(t.tonnes, 2)}</td><td className="px-2 py-1 text-right">{rp(t.income)}</td><td className="px-2 py-1 text-right">{rp(t.wage)}</td>
                                  </tr>
                                ))}</tbody>
                              </table>
                            </div>
                          )}
                        </section>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            )
          })}
        </TableBody>
        {shown.length > 0 && (
          <TableFooter><TableRow>
            <TableCell /><TableCell>Total {shown.length} truk</TableCell>
            <TableCell className="text-right tabular-nums">{num(sum(r => r.trips))}</TableCell><TableCell className="text-right tabular-nums">{num(sum(r => r.tonnes), 1)}</TableCell>
            <TableCell className="text-right tabular-nums"><Jt v={income} /></TableCell><TableCell className="text-right tabular-nums"><Jt v={sum(costs)} /></TableCell>
            <TableCell className="text-right tabular-nums"><Jt v={sum(r => r.profit)} /></TableCell>
            <TableCell className="text-right tabular-nums">{income ? pct(sum(r => r.profit) / income, 0, false) : '–'}</TableCell>
            <TableCell colSpan={3} />
          </TableRow></TableFooter>
        )}
      </Table>
    </Card>
  )
}

/**
 * The Laba and Seumur hidup tabs of Kinerja Truk (user, 2026-11-13: two questions, two views): this scope, and since each truck
 * started (that one ignores the period picker). The page owns the tabs; this draws the chart and the table of the tab shown.
 */
export function TruckProfit({ tab, profit, tolerance }: { tab: 'laba' | 'riwayat'; profit: TruckProfitData; tolerance: number }) {
  const { rows, lifetime, lifeColumns, inWorkshop, tripsByTruck } = profit
  const lifeCols: Col<Lifetime>[] = [
    { key: 'truck', label: 'Truk', cell: r => <Truck r={r} /> },
    ...lifeColumns.map(c => ({ key: c.code, label: c.name, num: true, cell: (r: Lifetime) => <Signed v={r.profits[c.code]} /> })),
    { key: 'lifetime', label: 'Seumur hidup', num: true, total: true, cell: r => <Signed v={r.lifetime} /> },
    { key: 'trend', label: 'Tren', num: true, cell: r => <Trend v={r.trend} /> },
  ]
  const chart = (tab === 'laba' ? rows.map(r => ({ id: r.truck_id, truck: r.truck, profit: Math.round(r.profit) })) : lifetime.map(r => ({ id: r.truck_id, truck: r.truck, profit: Math.round(r.lifetime) })))
    .sort((a, b) => a.profit - b.profit)

  return (
    <>
      <Panel title={tab === 'laba' ? 'Laba per truk' : 'Laba seumur hidup'}
        explain={tab === 'laba'
          ? 'Laba tiap truk di periode terpilih, dari yang paling rugi. Truk yang tidak jalan tetap muncul: leasingnya tetap biaya (truk mitra: ditanggung mitra lewat settlement). Klik batang untuk membuka truknya.'
          : 'Laba tiap periode sejak data ada, tidak ikut pilihan periode, dari yang paling rugi. Tren = periode selesai terakhir dibanding sebelumnya; periode yang masih berjalan belum dihitung. Klik batang untuk membuka truknya.'}>
          <ChartContainer config={chartConfig} className="h-72 w-full">
            <BarChart data={chart} className="cursor-pointer" onClick={e => {
              const c = chart.find(x => x.truck === e?.activeLabel)
              if (c) router.visit(route('hauling.trucks.show', { company: 'HL', truck: c.id }))
            }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="truck" tickLine={false} axisLine={false} interval={0} angle={-40} textAnchor="end" height={50} fontSize={11} />
              <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={v => num(v / 1e6) + ' jt'} />
              <ChartTooltip content={<ChartTooltipContent formatter={v => rp(Number(v))} />} />
              <Bar dataKey="profit" radius={3}>{chart.map(c => <Cell key={c.truck} fill={c.profit < 0 ? '#dc2626' : 'var(--color-profit)'} />)}</Bar>
            </BarChart>
          </ChartContainer>
      </Panel>

      {tab === 'laba'
        ? <PeriodTable rows={rows} tolerance={tolerance} inWorkshop={inWorkshop} tripsByTruck={tripsByTruck} />
        : <ReportTable cols={lifeCols} rows={lifetime} search="Cari truk, mitra…" />}
    </>
  )
}
