import { Link, router } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { Gauge, Loader2, Trash2 } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from 'recharts'
import { type ReactNode, useState } from 'react'
import { Confirm } from '@/components/confirm'
import { Field } from '@/components/field'
import { Ref, useOpens } from '@/components/ref'
import { StatusPill } from '@/components/status-pill'
import { type PeriodChoice, PeriodPicker, type ScopeValue } from '@/components/period-picker'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { InfoTip } from '@/components/info-tip'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { jt, num, pct, rp, stamp, today, when } from '@/lib/format'
import { cn } from '@/lib/utils'
import { type Col, ReportTable } from '../../owner/parts'
import { Figures } from '../period-tools'
import { CLAIM_LEGEND, CLAIM_STATUS, type Twin, Twins } from '../fuel-claims/index'
import { STATUS, type TruckRow } from '../truck-status'
import { TRIP_LEGEND, TRIP_STATUS } from '../trips/index'
import { TruckActions, TruckSpec, type TruckSpecProps } from './spec'
import { litersOver } from '../claim-variance'
import { type Panel, type Story, TruckStory } from './story'
import { DriverLink, RouteLink } from '../links'

type Sum = { trips: number; tonnes: number; income: number; wages: number }
type Trip = { id: number; number: string; date: string; status: keyof typeof TRIP_STATUS; route: string; routeId: number; driver: string; driverId: number; tonnes: number; income: number; wage: number; claim: string | null; claimId: number | null }
type Job = { id: number; company: string; number: string; in: string; out: string | null; complaint: string | null; mechanics: string; total: number; lines: { item: string; qty: number; amount: number }[] }
type TankRow = { date: string; kind: 'fill' | 'trip' | 'arrival' | 'check'; id: number; number: string; driver: string | null; driverId?: number; liters: number; balance: number; note?: string }
type Claim = { id: number; twins: Twin[]; number: string; date: string; driver: string | null; driverId: number; liters: number; standard: number; variance: number; over: boolean; amount: number; status: keyof typeof CLAIM_STATUS }

type Props = {
  truck: TruckSpecProps
  status: TruckRow | null
  scope: ScopeValue
  periods: PeriodChoice[]
  tolerance: number
  kpis: Sum & { profit: number | null }
  byPeriod: { id: number; name: string; picked: boolean; income?: number; wages?: number; fuel?: number; workshop?: number; other?: number; leasing?: number; profit?: number }[]
  byMonth: { month: string; from: string; to: string; picked: boolean; trips: number; tonnes: number; wsta: number; outside: number }[]
  trips: Trip[]
  drivers: Named[]
  routes: Named[]
  jobs: Job[]
  outside: { number: string; date: string; note: string | null; amount: number }[]
  claims: Claim[]
  tank: { capacity: number | null; opening: number; unclaimed: number; removed: string[]; rows: TankRow[] }
  story: Story | null
}

const money = { tickFormatter: (v: number) => `${num(v / 1e6, 1)} jt`, width: 52 }
const periodConfig = {
  income: { label: 'Pendapatan', color: '#64748b' },
  wages: { label: 'Upah sopir', color: '#94a3b8' }, fuel: { label: 'Solar', color: '#f59e0b' }, workshop: { label: 'Bengkel', color: '#f97316' },
  other: { label: 'Biaya lain', color: '#a78bfa' }, leasing: { label: 'Leasing', color: '#64748b' }, profit: { label: 'Laba', color: '#2563eb' },
} satisfies ChartConfig
const workshopConfig = { wsta: { label: 'Bengkel internal', color: '#f97316' }, outside: { label: 'Bengkel luar', color: '#fdba74' } } satisfies ChartConfig
const workConfig = { tonnes: { label: 'Ton', color: '#93c5fd' }, trips: { label: 'Rit', color: '#2563eb' } } satisfies ChartConfig
const tankConfig = { balance: { label: 'Estimasi di tangki (L)', color: '#0ea5e9' } } satisfies ChartConfig
const fuelConfig = { liters: { label: 'Solar diklaim (L)', color: '#f59e0b' }, standard: { label: 'Standar (L)', color: '#94a3b8' } } satisfies ChartConfig

type PeriodRow = Props['byPeriod'][number]

/** The period chart's tooltip as a small laba-rugi: Pendapatan, each cost, = Laba. */
function PnlTooltip({ active, payload }: { active?: boolean; payload?: { payload: PeriodRow }[] }) {
  if (!active || !payload?.length) return null
  const r = payload[0].payload
  const line = (label: string, v: number | undefined, sign: string, strong = false, color?: string) => (
    <div className={cn('flex items-center justify-between gap-6', strong && 'border-t pt-1 font-semibold')}>
      <span className="inline-flex items-center gap-1.5">{color && <span className="size-2.5 rounded-[2px]" style={{ background: color }} />}{label}</span>
      <span className="tabular-nums">{sign}{rp(Math.abs(v ?? 0))}</span>
    </div>
  )
  return (
    <div className="grid min-w-56 gap-1 rounded-lg border bg-background px-3 py-2 text-xs shadow-xl">
      <div className="font-medium">{r.name}</div>
      {line('Pendapatan', r.income, '')}
      {(['wages', 'fuel', 'workshop', 'other', 'leasing'] as const).map(k => <div key={k}>{line(periodConfig[k].label, r[k], '− ', false, periodConfig[k].color)}</div>)}
      {line('Laba', r.profit, (r.profit ?? 0) < 0 ? '−' : '', true)}
    </div>
  )
}

/** Bars outside the scope picked fade, so an all-time chart still shows where the page's figures sit. */
const fade = (rows: { picked: boolean }[], fill: string) => rows.map((r, i) => <Cell key={i} fill={fill} fillOpacity={r.picked ? 1 : 0.3} />)

function Chart({ id, title, note, action, children, className }: { id?: string; title: string; note: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card id={id} className={cn('scroll-mt-20', className)}>
      <CardHeader><CardTitle className="flex items-center gap-2">{title} <InfoTip>{note}</InfoTip></CardTitle>{action && <CardAction>{action}</CardAction>}</CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

/** A filter chip that switches one condition on and off, with its count. */
/** An on/off filter that narrows whichever tab is picked (a checkbox, so it doesn't read as one more tab). */
const Only = ({ on, onChange, label, n }: { on: boolean; onChange: (v: boolean) => void; label: string; n: number }) => (
  <Label className="h-8 cursor-pointer gap-2 font-normal">
    <Checkbox checked={on} onCheckedChange={v => onChange(!!v)} /> Hanya {label} <span className="text-muted-foreground tabular-nums">{n}</span>
  </Label>
)

const Empty = ({ children }: { children: ReactNode }) => <p className="py-10 text-center text-sm text-muted-foreground">{children}</p>

type Named = Sum & { id: number; name: string }
const sumCols = (label: 'Sopir' | 'Rute'): Col<Named>[] => [
  { key: 'name', label, cell: r => <span className="font-medium">{label === 'Sopir' ? <DriverLink id={r.id} name={r.name} /> : <RouteLink id={r.id} code={r.name} />}</span> },
  { key: 'trips', label: 'Rit', num: true, total: n => num(n) },
  { key: 'tonnes', label: 'Ton', num: true, total: n => num(n, 1), cell: r => num(r.tonnes, 1) },
  { key: 'income', label: 'Pendapatan', num: true, total: true, cell: r => rp(r.income) },
  { key: 'wages', label: 'Upah', num: true, total: true, cell: r => rp(r.wages) },
]

/** One truck (user, 2026-10-31): status now, the money per period, workshop and work per month, and the logs of the scope picked. */
export default function TruckShow({ truck: t, status, scope, periods, tolerance, kpis, byPeriod, byMonth, trips, drivers, routes, jobs, outside, claims, tank, story }: Props) {
  const s = status && STATUS[status.status]
  const fuelChart = claims.map(c => ({ ...c, label: `${c.number} · ${c.date}` }))
  const liters = claims.reduce((n, c) => n + c.liters, 0), standard = claims.reduce((n, c) => n + c.standard, 0)
  const fuel = standard ? (liters - standard) / standard : null
  // what the Servis section lists as billed = the bengkel cost inside Laba (an open job is not billed yet)
  const billed = jobs.reduce((n, j) => n + (j.out ? j.total : 0), 0) + outside.reduce((n, o) => n + o.amount, 0)
  const inWorkshop = jobs.filter(j => !j.out).length
  const can = useCan()
  const opensCompany = useOpens()
  const [panel, setPanel] = useState<Panel | null>(null)
  // a figure opens its breakdown; without a story (nothing in the scope) it jumps to its section as before
  const opens = (p: Panel) => (story?.profit != null ? { onClick: () => setPanel(p) } : {})
  const go = (q: Record<string, string>) => router.get(location.pathname, q, { preserveScroll: true, preserveState: true })
  // two questions, two views: the period picked, and every period since the data began (that one ignores the picker)
  const [tab, setTab] = useState<'period' | 'riwayat'>(() => (new URLSearchParams(window.location.search).get('tampil') === 'riwayat' ? 'riwayat' : 'period'))
  const pick = (v: 'period' | 'riwayat') => {
    setTab(v)
    const url = new URL(window.location.href)
    v === 'riwayat' ? url.searchParams.set('tampil', 'riwayat') : url.searchParams.delete('tampil')
    window.history.replaceState(window.history.state, '', url)
  }
  const open = (q: Record<string, string>) => { pick('period'); go(q) }
  const month = (m?: string | number) => { const at = byMonth.find(x => x.month === m); if (at) open({ view: 'range', from: at.from, to: at.to }) }
  const [checking, setChecking] = useState(false)
  const [removing, setRemoving] = useState<TankRow | null>(null)
  const [kind, setKind] = useState<'fill' | 'trip' | 'check' | 'all'>('all')
  // "Isi" = a claim's fill or a port fill recorded at a trip's Tiba
  const ofKind = (r: TankRow, k: typeof kind) => k === 'all' || r.kind === k || (k === 'fill' && r.kind === 'arrival')
  const EVENT = { fill: 'Isi', arrival: 'Isi pelabuhan', trip: 'Ritase', check: 'Cek tangki' }
  const [claimStatus, setClaimStatus] = useState<keyof typeof CLAIM_STATUS | 'all'>('all')
  const [overOnly, setOverOnly] = useState(false)
  const [tripStatus, setTripStatus] = useState<keyof typeof TRIP_STATUS | 'all'>('all')
  const [unclaimed, setUnclaimed] = useState(false)
  const isOver = (c: Claim) => c.over
  const cap = tank.capacity
  // the verdict counts from the latest check in the scope: what came before it was dealt with
  const lastCheck = tank.rows.map(r => r.kind).lastIndexOf('check')
  const since = lastCheck < 0 ? null : tank.rows[lastCheck]
  const peak = tank.rows.slice(Math.max(lastCheck, 0)).reduce((m, r) => Math.max(m, r.balance), since ? since.balance : tank.opening)
  const closing = tank.rows.at(-1)?.balance ?? tank.opening
  const tone = (b: number) => (cap !== null && b > cap ? 'font-medium text-red-600' : b < 0 ? 'text-amber-600' : undefined)

  return (
    <AppLayout title={`Truk ${t.code}`} active="Master" pin={tab === 'period'}
      actions={<>
        <TruckActions t={t} onTankCheck={() => setChecking(true)} />
        {tab === 'period' && <PeriodPicker value={scope} periods={periods} onPick={q => router.get(location.pathname, q, { preserveScroll: true, preserveState: true })} />}
      </>}>

      <TruckSpec t={t} now={status && s && <>
        <span className="inline-flex items-center gap-2 font-medium"><span className={cn('size-2 rounded-full', s.dot)} /> {s.label}</span>
        <span>{status.detail}</span>
        {status.since && <span className="text-muted-foreground">sejak {when(status.since, { year: false })}</span>}
      </>} />

      <Tabs value={tab} onValueChange={v => pick(v as 'period' | 'riwayat')}>
        <TabsList><TabsTrigger value="period">Periode terpilih</TabsTrigger><TabsTrigger value="riwayat">Riwayat</TabsTrigger></TabsList>
      </Tabs>

      {tab === 'period' ? <>
      <Figures items={[
        { ...opens('trips'), label: 'Rit', value: num(kpis.trips), note: `${num(kpis.tonnes, 1)} ton`, href: '#ritase' },
        { ...opens('income'), label: 'Pendapatan', value: jt(kpis.income), note: `upah sopir ${jt(kpis.wages)}`, href: '#ritase' },
        { ...opens('net'), label: 'Laba', value: kpis.profit === null ? '–' : jt(kpis.profit), strong: true, tone: kpis.profit === null ? undefined : kpis.profit < 0 ? 'bad' : 'good',
          note: <>{kpis.profit !== null && kpis.trips > 0 && `${rp(Math.round(kpis.profit / kpis.trips))} per rit · `}{t.own ? 'setelah semua biaya' : 'milik mitra lewat settlement'}</> },
        { ...opens('fuel'), label: 'Solar vs standar', value: fuel === null ? '–' : pct(fuel, 1), tone: fuel !== null && fuel > tolerance ? 'bad' : undefined, href: '#solar',
          note: claims.length ? `${num(claims.length)} klaim · ${num(liters)} L, standar ${num(standard)} L` : 'belum ada klaim' },
        { ...opens('days'), label: 'Servis', value: num(jobs.length + outside.length), href: '#servis',
          note: `${rp(billed)} ditagih${inWorkshop ? ` · ${inWorkshop} masih di bengkel` : ''}` },
        { label: 'Sopir', value: num(drivers.length), href: '#sopir',
          note: drivers[0] ? `terbanyak ${drivers[0].name} · ${num(drivers[0].trips)} rit` : 'belum ada ritase selesai' },
      ]} />

      {story && <TruckStory story={story} drivers={drivers} panel={panel} onPanel={setPanel} />}

      <Chart id="solar" title="Estimasi solar di tangki" note={`${scope.label}, diteruskan dari sebelumnya: + liter tiap klaim, − standar rute tiap ritase. Sisa solar terbawa ke pengisian berikutnya, jadi isi ulang tidak terbaca boros. Cek tangki menyetel estimasi ke isi yang terbaca.`}
        action={can('approve') && <Button variant="outline" size="sm" onClick={() => setChecking(true)}><Gauge /> Catat cek tangki</Button>}>
        {tank.rows.length ? <>
          <ChartContainer config={tankConfig} className="h-60 w-full">
            <ComposedChart data={[{ date: 'awal', balance: tank.opening }, ...tank.rows]} className="cursor-pointer" onClick={e => {
              const r = tank.rows[Number(e?.activeTooltipIndex) - 1] // the first point is the opening; a cek tangki has no page
              if (r && r.kind !== 'check') router.visit(route(r.kind === 'fill' ? 'hauling.fuel-claims.show' : 'hauling.trips.show', r.id))
            }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="date" tickLine={false} axisLine={false} fontSize={11} minTickGap={24} />
              <YAxis tickLine={false} axisLine={false} width={44} />
              <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, p) => { const r = p?.[0]?.payload as TankRow | undefined; return r?.number ? `${r.date} · ${EVENT[r.kind].toLowerCase()} ${r.number} (${r.liters > 0 ? '+' : '−'}${num(Math.abs(r.liters))} L)` : 'Awal' }} />} />
              <ReferenceLine y={0} stroke="var(--border)" />
              {cap !== null && <ReferenceLine y={cap} stroke="#dc2626" strokeDasharray="4 4" label={{ value: `kapasitas ${num(cap)} L`, position: 'insideTopLeft', fontSize: 11, fill: '#dc2626' }} />}
              <Line dataKey="balance" type="stepAfter" stroke="var(--color-balance)" strokeWidth={2} dot={false} />
            </ComposedChart>
          </ChartContainer>
          <p className="pb-3 text-sm">
            Awal {num(tank.opening)} L · akhir {num(closing)} L · tertinggi{since && ` sejak cek tangki ${since.date}`} <span className={tone(peak)}>{num(peak)} L</span>.{' '}
            {cap === null ? <span className="text-muted-foreground">Isi kapasitas tangki di Master → Truk untuk menandai pemakaian di atas standar.</span>
              : peak > cap ? <span className="font-medium text-red-600">Estimasi pernah {num(peak - cap)} L di atas kapasitas {num(cap)} L: solar terpakai setidaknya sebanyak itu lebih dari standar.</span>
              : <span className="text-emerald-700 dark:text-emerald-400">Tidak pernah melebihi kapasitas {num(cap)} L: pemakaian masih dalam standar.</span>}
            {closing < 0 && <span className="text-muted-foreground"> Di bawah nol: {tank.unclaimed ? `${num(tank.unclaimed)} ritase belum masuk klaim solar, jadi pengisiannya belum tercatat` : 'pemakaian lebih irit dari standar, atau ada pengisian yang belum diklaim'}.</span>}
          </p>
          <ReportTable<TankRow> rows={tank.rows.filter(r => ofKind(r, kind))} search="Cari klaim, ritase, sopir…"
            tools={<Tabs value={kind} onValueChange={v => setKind(v as typeof kind)}>
              <TabsList>{([['all', 'Semua'], ['fill', 'Isi'], ['trip', 'Ritase'], ['check', 'Cek tangki']] as const).map(([k, label]) => (
                <TabsTrigger key={k} value={k}>{label} <span className="text-muted-foreground tabular-nums">{tank.rows.filter(r => ofKind(r, k)).length}</span></TabsTrigger>
              ))}</TabsList>
            </Tabs>}
            cols={[
            { key: 'date', label: 'Tanggal' },
            { key: 'number', label: 'Kejadian', cell: r => r.kind === 'check'
              ? <div><span className="inline-flex items-center gap-1 font-medium text-violet-700 dark:text-violet-400"><Gauge className="size-3.5" /> Cek tangki</span><div className="text-xs text-muted-foreground">{r.note}</div></div>
              : <span className="whitespace-nowrap">{EVENT[r.kind]} <Link href={route(r.kind === 'fill' ? 'hauling.fuel-claims.show' : 'hauling.trips.show', r.id)} className="font-medium text-primary hover:underline">{r.number}</Link></span> },
            { key: 'driver', label: 'Sopir / dicatat', cell: r => <DriverLink id={r.driverId ?? null} name={r.driver} /> },
            { key: 'liters', label: 'Liter', num: true, cell: r => <span className={cn(r.kind === 'check' ? 'text-violet-700 dark:text-violet-400' : r.liters > 0 && 'text-sky-700 dark:text-sky-400')}>{r.kind === 'check' && 'koreksi '}{r.liters > 0 ? '+' : '−'}{num(Math.abs(r.liters))}</span> },
            { key: 'balance', label: 'Estimasi di tangki', num: true, cell: r => <span className="inline-flex items-center gap-1">
              <span className={r.kind === 'check' ? 'font-medium' : tone(r.balance)}>{num(r.balance)} L</span>
              {r.kind === 'check' && can('approve') && <Button size="icon-sm" variant="ghost" aria-label="Hapus cek tangki" className="text-destructive" onClick={() => setRemoving(r)}><Trash2 /></Button>}
            </span> },
          ]} />
          {tank.removed.length > 0 && <p className="pt-2 text-xs text-muted-foreground">Cek tangki yang dihapus: {tank.removed.join(' · ')}.</p>}
        </> : <Empty>Tidak ada pengisian atau ritase di {scope.label.toLowerCase()}.</Empty>}
      </Chart>

      <Chart title="Solar vs standar per klaim" note={`${scope.label}: liter diklaim dibanding standar rutenya; toleransi ${pct(tolerance, 0, false)}`}>
        {claims.length ? <>
          <ChartContainer config={fuelConfig} className="h-56 w-full">
            <BarChart data={fuelChart} className="cursor-pointer" onClick={e => { const c = fuelChart.find(x => x.label === e?.activeLabel); if (c) router.visit(route('hauling.fuel-claims.show', c.id)) }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
              <YAxis tickLine={false} axisLine={false} width={44} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="standard" fill="var(--color-standard)" radius={3} />
              <Bar dataKey="liters" fill="var(--color-liters)" radius={3} />
            </BarChart>
          </ChartContainer>
          <ReportTable<Claim> rows={claims.filter(c => (claimStatus === 'all' || c.status === claimStatus) && (!overOnly || isOver(c)))} search="Cari klaim, sopir…"
            tools={<>
              <Tabs value={claimStatus} onValueChange={v => setClaimStatus(v as typeof claimStatus)}>
                <TabsList>{(['all', ...Object.keys(CLAIM_STATUS)] as (keyof typeof CLAIM_STATUS | 'all')[]).map(s => (
                  <TabsTrigger key={s} value={s}>{s === 'all' ? 'Semua' : CLAIM_STATUS[s][0]} <span className="text-muted-foreground tabular-nums">{s === 'all' ? claims.length : claims.filter(c => c.status === s).length}</span></TabsTrigger>
                ))}</TabsList>
              </Tabs>
              <Only on={overOnly} onChange={setOverOnly} label="di atas toleransi" n={claims.filter(isOver).length} />
            </>}
            cols={[
            { key: 'number', label: 'Klaim', cell: c => <><Link href={route('hauling.fuel-claims.show', c.id)} className="font-medium text-primary hover:underline">{c.number}</Link><Twins twins={c.twins} /></> },
            { key: 'date', label: 'Tanggal' }, { key: 'driver', label: 'Sopir', cell: c => <DriverLink id={c.driverId} name={c.driver} /> },
            { key: 'liters', label: 'Diklaim (L)', num: true, total: n => num(n), cell: c => num(c.liters) },
            { key: 'standard', label: 'Standar rute (L)', num: true, total: n => num(n), cell: c => num(c.standard) },
            { key: 'variance', label: 'Selisih', num: true, cell: c => <span className={cn('whitespace-nowrap tabular-nums', c.over && 'font-medium text-red-600')}>{litersOver(c.liters, c.standard)} <span className="text-xs text-muted-foreground">{pct(c.variance, 1)}</span></span> },

            { key: 'amount', label: 'Jumlah', num: true, total: true, cell: c => rp(c.amount) },
            { key: 'status', label: 'Status', legend: CLAIM_LEGEND, cell: c => <StatusPill style={CLAIM_STATUS[c.status]} /> },
          ]} />
        </> : <Empty>Tidak ada klaim solar di {scope.label.toLowerCase()}.</Empty>}
      </Chart>

      <div id="sopir" className="grid scroll-mt-20 gap-5 lg:grid-cols-2">
        <ReportTable rows={drivers} search="Cari sopir…" empty="Belum ada ritase selesai." cols={sumCols('Sopir')} />
        <ReportTable rows={routes} search="Cari rute…" empty="Belum ada ritase selesai." cols={sumCols('Rute')} />
      </div>

      <div id="ritase" className="scroll-mt-20">
        <h2 className="flex items-center gap-2 text-lg font-semibold">Ritase <InfoTip>{scope.label}, terbaru di atas. Surat tugas yang masih jalan ikut tampil; yang batal tidak.</InfoTip></h2>
      </div>
      <ReportTable<Trip> rows={trips.filter(r => (tripStatus === 'all' || r.status === tripStatus) && (!unclaimed || !r.claimId))} search="Cari surat tugas, rute, sopir…" empty="Tidak ada ritase."
        tools={<>
          <Tabs value={tripStatus} onValueChange={v => setTripStatus(v as typeof tripStatus)}>
            <TabsList>{(['all', 'open', 'done'] as const).map(s => (
              <TabsTrigger key={s} value={s}>{s === 'all' ? 'Semua' : TRIP_STATUS[s][0]} <span className="text-muted-foreground tabular-nums">{s === 'all' ? trips.length : trips.filter(r => r.status === s).length}</span></TabsTrigger>
            ))}</TabsList>
          </Tabs>
          <Only on={unclaimed} onChange={setUnclaimed} label="belum diklaim" n={trips.filter(r => !r.claimId).length} />
        </>}
        cols={[
        { key: 'number', label: 'Surat tugas', cell: r => <Link href={route('hauling.trips.show', r.id)} className="font-medium whitespace-nowrap text-primary hover:underline">{r.number}</Link> },
        { key: 'date', label: 'Tanggal', cell: r => <span className="whitespace-nowrap">{r.date}</span> },
        { key: 'route', label: 'Rute', cell: t => <RouteLink id={t.routeId} code={t.route} /> }, { key: 'driver', label: 'Sopir', cell: t => <DriverLink id={t.driverId} name={t.driver} /> },
        { key: 'tonnes', label: 'Ton', num: true, total: n => num(n, 1), cell: r => num(r.tonnes, 1) },
        { key: 'income', label: 'Pendapatan', num: true, total: true, cell: r => rp(r.income) },
        { key: 'wage', label: 'Upah', num: true, total: true, cell: r => rp(r.wage) },
        { key: 'claim', label: 'Klaim solar', cell: r => r.claimId ? <Link href={route('hauling.fuel-claims.show', r.claimId)} className="text-primary hover:underline">{r.claim}</Link> : <span className="text-muted-foreground">belum</span> },
        { key: 'status', label: 'Status', legend: TRIP_LEGEND, cell: r => <StatusPill style={TRIP_STATUS[r.status]} /> },
      ]} />

      <div id="servis" className="scroll-mt-20">
        <h2 className="flex items-center gap-2 text-lg font-semibold">Servis <InfoTip>Work order Bengkel kita (yang masih di bengkel selalu tampil) dan tagihan bengkel luar, {scope.label}.</InfoTip></h2>
      </div>
      {jobs.length === 0 && outside.length === 0 && <Card><CardContent><Empty>Tidak ada servis.</Empty></CardContent></Card>}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {jobs.map(j => (
          <Card key={j.id} size="sm">
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2"><Ref href={opensCompany(j.company) ? route('workshop.work-orders.show', { company: j.company, workOrder: j.id }) : null}>{j.number}</Ref> {!j.out && <Badge variant="outline" className="border-orange-300 text-orange-700 dark:text-orange-300">masih di bengkel</Badge>}</CardTitle>
              <CardDescription>Masuk {stamp(j.in)}{j.out ? ` · selesai ${j.out}` : ''}{j.mechanics && ` · ${j.mechanics}`}{j.complaint && <span className="block text-foreground">{j.complaint}</span>}</CardDescription>
            </CardHeader>
            <CardContent className="text-sm">
              <ul className="divide-y">
                {j.lines.map((l, i) => <li key={i} className="flex justify-between gap-3 py-1"><span>{l.item} <span className="text-muted-foreground">× {num(l.qty)}</span></span><span className="tabular-nums">{rp(l.amount)}</span></li>)}
                <li className="flex justify-between gap-3 pt-1.5 font-medium"><span>Total{!j.out && ' sejauh ini'}</span><span className="tabular-nums">{rp(j.total)}</span></li>
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
      {outside.length > 0 && (
        <ReportTable rows={outside} search="Cari tagihan bengkel luar…" cols={[
          { key: 'number', label: 'Bengkel luar', cell: r => <span className="font-medium">{r.number}</span> },
          { key: 'date', label: 'Tanggal' }, { key: 'note', label: 'Keterangan' },
          { key: 'amount', label: 'Jumlah', num: true, total: true, cell: r => rp(r.amount) },
        ]} />
      )}
      {checking && <TankCheckForm truck={t} capacity={cap} onClose={() => setChecking(false)} />}
      <Confirm open={!!removing} title="Hapus cek tangki ini?" destructive confirmLabel="Hapus" onCancel={() => setRemoving(null)}
        description={`${removing?.date}: ${num(removing?.balance ?? 0)} L (${removing?.note}). Estimasi kembali dihitung tanpa cek ini; catatannya tetap tersimpan dengan nama yang menghapus.`}
        onConfirm={() => router.delete(route('hauling.trucks.tank-checks.destroy', { truck: t.id, check: removing!.id }), { preserveScroll: true, onSuccess: () => setRemoving(null) })} />
      </> : <>
        {/* every period since the data began, the picker is hidden (user, 2026-11-26); a bar opens that period */}
      <Chart id="laba" title="Laba dan biaya per periode" note="Semua periode sejak data ada (yang dipilih tebal). Batang = biaya bertumpuk, garis abu putus-putus = pendapatan, garis biru = laba (pendapatan − semua biaya). Arahkan ke periode untuk rinciannya, klik untuk membukanya.">
        {/* what the truck still owes, only while it owes it (user, 2026-11-13: not a fact of every truck, so not on the spec card) */}
        {(t.leasingLeft > 0 || t.dpLeft > 0) && (
          <p className="mb-4 rounded-lg bg-muted/50 px-3 py-2 text-sm">
            <span className="text-muted-foreground">Cicilan truk: </span>
            {[t.leasingLeft > 0 && `leasing ${jt(t.leasing)}/bulan, sisa ${jt(t.leasingLeft)}`, t.dpLeft > 0 && `DP ${jt(t.dp)}/bulan, sisa ${jt(t.dpLeft)}`].filter(Boolean).join(' · ')}
          </p>
        )}
        {byPeriod.length ? (
          <ChartContainer config={periodConfig} className="h-72 w-full">
            <ComposedChart data={byPeriod} className="cursor-pointer" onClick={e => { const p = byPeriod.find(x => x.name === e?.activeLabel); if (p) open({ period: String(p.id) }) }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={11} />
              <YAxis tickLine={false} axisLine={false} {...money} />
              <ReferenceLine y={0} stroke="var(--border)" />
              <ChartTooltip content={<PnlTooltip />} />
              <ChartLegend content={<ChartLegendContent />} />
              {(['wages', 'fuel', 'workshop', 'other', 'leasing'] as const).map(k => <Bar key={k} dataKey={k} stackId="cost" fill={`var(--color-${k})`} maxBarSize={64}>{fade(byPeriod, `var(--color-${k})`)}</Bar>)}
              <Line dataKey="income" type="monotone" stroke="var(--color-income)" strokeWidth={1.5} strokeDasharray="5 4" dot={{ r: 2.5 }} />
              <Line dataKey="profit" type="monotone" stroke="var(--color-profit)" strokeWidth={2.5} dot={{ r: 3 }} />
            </ComposedChart>
          </ChartContainer>
        ) : <Empty>Belum ada periode.</Empty>}
      </Chart>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Chart title="Biaya bengkel per bulan" note="Semua waktu (bulan yang dipilih tebal): tagihan Bengkel kita dan bengkel luar. Naik terus = truk mulai menua.">
          {byMonth.some(m => m.wsta || m.outside) ? (
            <ChartContainer config={workshopConfig} className="h-60 w-full">
              <BarChart data={byMonth} className="cursor-pointer" onClick={e => month(e?.activeLabel)}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis tickLine={false} axisLine={false} {...money} />
                <ChartTooltip content={<ChartTooltipContent formatter={(v, n) => <span className="flex w-full justify-between gap-4"><span>{workshopConfig[n as keyof typeof workshopConfig]?.label}</span><span className="tabular-nums">{rp(Number(v))}</span></span>} />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="wsta" stackId="w" fill="var(--color-wsta)" maxBarSize={40}>{fade(byMonth, 'var(--color-wsta)')}</Bar>
                <Bar dataKey="outside" stackId="w" fill="var(--color-outside)" radius={[3, 3, 0, 0]} maxBarSize={40}>{fade(byMonth, 'var(--color-outside)')}</Bar>
              </BarChart>
            </ChartContainer>
          ) : <Empty>Belum ada biaya bengkel.</Empty>}
        </Chart>
        <Chart title="Rit dan ton per bulan" note="Semua waktu (bulan yang dipilih tebal): seberapa sering truk ini jalan.">
          {byMonth.some(m => m.trips) ? (
            <ChartContainer config={workConfig} className="h-60 w-full">
              <ComposedChart data={byMonth} className="cursor-pointer" onClick={e => month(e?.activeLabel)}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis yAxisId="t" tickLine={false} axisLine={false} width={44} />
                <YAxis yAxisId="r" orientation="right" tickLine={false} axisLine={false} width={32} allowDecimals={false} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar yAxisId="t" dataKey="tonnes" fill="var(--color-tonnes)" radius={3} maxBarSize={40}>{fade(byMonth, 'var(--color-tonnes)')}</Bar>
                <Line yAxisId="r" dataKey="trips" type="monotone" stroke="var(--color-trips)" strokeWidth={2} dot={{ r: 2.5 }} />
              </ComposedChart>
            </ChartContainer>
          ) : <Empty>Belum ada ritase.</Empty>}
        </Chart>
      </div>
      </>}
    </AppLayout>
  )
}

/** Cek tangki: the litres read in the tank at the end of a day; the estimate continues from it. */
function TankCheckForm({ truck, capacity, onClose }: { truck: Props['truck']; capacity: number | null; onClose: () => void }) {
  const form = useForm({ date: today(), liters: '', note: '' })
  const submit = (e: React.FormEvent) => (e.preventDefault(), form.post(route('hauling.trucks.tank-checks.store', truck.id), { preserveScroll: true, onSuccess: onClose }))
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cek tangki {truck.code}</DialogTitle>
          <DialogDescription>Isi solar yang benar-benar ada di tangki. Estimasi lanjut dari angka ini; riwayat sebelumnya tetap tampil.</DialogDescription>
        </DialogHeader>
        <form id="tank-check" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Tanggal" required error={form.errors.date} hint="Isi di akhir hari itu, setelah ritasenya">
            <Input type="date" max={today()} value={form.data.date} onChange={e => form.setData('date', e.target.value)} />
          </Field>
          <Field label="Liter di tangki" required error={form.errors.liters} hint={capacity ? `Kapasitas ${num(capacity)} L; baru diisi penuh = ${num(capacity)}` : 'Dari dipstik atau meteran'}>
            <Input type="number" inputMode="decimal" min={0} max={capacity ?? undefined} value={form.data.liters} onChange={e => form.setData('liters', e.target.value)} />
          </Field>
          <Field label="Alasan" required error={form.errors.note} className="sm:col-span-2" hint="Mis. dicek dipstik setelah teguran ke sopir; mulai hitung baru">
            <Input value={form.data.note} onChange={e => form.setData('note', e.target.value)} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="tank-check" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
