// The charts of Ringkasan (not a page). Colours: one per company as its badge; jalan / bengkel / nganggur as Status Truk.
import { Link, router } from '@inertiajs/react'
import { ArrowRight, Check, ChevronDown, Clock, Scissors, Wrench } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ReferenceLine, XAxis, YAxis } from 'recharts'
import { Change } from '@/components/change'
import { Facts } from '@/components/facts'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { jt, num, pct, rp, today } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Co } from './parts'

export type CompanyFigure = { code: string; name: string; kind?: string; sales: number; margin: number }
export type FleetRow = { truck_id: number; truck: string; partner: string | null; trips: number; profit: number; income: number; days: DayCount; company: string }
export type DayCount = { trip: number; workshop: number; idle: number }
export type FleetDay = DayCount & { date: string; label: string; rit: number }
/** What one date holds: its finished trips, and the trucks with a Bengkel job open (`ran` = it also made a trip that day). */
export type DayDetail = {
  trips?: { id: number; number: string; truck_id: number; truck: string | null; driver_id: number | null; driver: string | null; route: string | null; tonnes: number; company: string }[]
  workshop?: { truck_id: number; truck: string | null; job: string; since: string | null; until: string | null; ran: boolean; company: string }[]
}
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
export function CompanyChart({ data, href, partnerProfit = 0, costs = [] }: { data: CompanyFigure[]; href: (code: string) => string; partnerProfit?: number; costs?: { label: string; amount: number; company: string }[] }) {
  const [on, setOn] = useState<string[]>(() => data.map(d => d.code))
  const shade = (code: string) => SHADES[data.findIndex(d => d.code === code) % SHADES.length]
  const picked = data.filter(d => on.includes(d.code))
  const sales = picked.reduce((n, d) => n + d.sales, 0)
  const margin = picked.reduce((n, d) => n + d.margin, 0)
  const cost = sales - margin
  const loss = margin < 0
  const biggest = costs.filter(c => on.includes(c.company)).sort((a, b) => b.amount - a.amount)[0] // the cost behind most of the biaya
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
    <div className="flex h-full flex-col justify-between gap-4">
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
          {/* a slot that is there whatever is ticked, so the card keeps its height */}
          {costs.length > 0 && <li className="h-4 pl-5 text-xs text-muted-foreground">{biggest && cost > 0 && <>Terbesar: <b className="font-semibold text-foreground">{biggest.label}</b> {jt(biggest.amount)} · {pct(biggest.amount / cost, 0, false)} dari biaya</>}</li>}
          {line('profit', dot(loss ? '#dc2626' : '#059669'), loss ? 'Rugi' : 'Laba', jt(margin), sales ? pct(margin / sales, 0, false) : '', loss ? 'text-red-600' : margin > 0 ? 'text-emerald-700' : undefined)}
          {partnerProfit !== 0 && <li className="h-[2.125rem] pt-1 pl-5">{data.some(d => d.kind === 'HL' && on.includes(d.code)) && (() => {
            // the laba is two parts: Armada's own trucks and the partners' trucks (theirs, settled with them): shown as a bar, not a sentence
            const own = margin - partnerProfit, wide = Math.abs(own) + Math.abs(partnerProfit) || 1
            return (
              <div className="grid gap-1.5">
                <div className="flex h-2 gap-0.5">
                  <span className={cn('rounded-sm', own >= 0 ? 'bg-emerald-600' : 'bg-red-500')} style={{ flexGrow: Math.abs(own) / wide, flexBasis: 0 }} />
                  <span className="rounded-sm" style={{ flexGrow: Math.abs(partnerProfit) / wide, flexBasis: 0, backgroundImage: 'repeating-linear-gradient(45deg, #94a3b8 0 3px, #e2e8f0 3px 6px)' }} />
                </div>
                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5"><span className={cn('size-2 rounded-sm', own >= 0 ? 'bg-emerald-600' : 'bg-red-500')} />Truk sendiri <b className="font-semibold text-foreground tabular-nums">{jt(own)}</b></span>
                  <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ backgroundImage: 'repeating-linear-gradient(45deg, #94a3b8 0 2px, #e2e8f0 2px 4px)' }} />Truk mitra (milik mitra) <b className="font-semibold text-foreground tabular-nums">{jt(partnerProfit)}</b></span>
                </div>
              </div>
            )
          })()}</li>}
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


/** That day's finished trips, in a Hauling company (the first one by default). */
const openDay = (date: string, company = 'HL') => route('hauling.trips.index', { company, tab: 'done', view: 'range', from: date, to: date })

const ritConfig = { rit: { label: 'Rit', color: '#7dd3fc' }, ton: { label: 'Ton', color: '#0369a1' } } satisfies ChartConfig

/**
 * Rit and tonnes per day of the period (user, 2026-11-27: instead of the best and worst trucks, which Kinerja Truk has; the line is the
 * tonnes, not an average): both totals, whether the last week ran above or below the week before (in rit), bars of rit with the tonnes as
 * a line on its own axis. A bar opens that day's trips. The chart stretches to the height of the
 * card beside it.
 */
export function RitTrend({ days: all, tonnes }: { days: FleetDay[]; tonnes: Record<string, number> }) {
  const days = all.filter(d => d.date !== today()).map(d => ({ ...d, ton: tonnes[d.date] ?? 0 })) // today is not over: its trips are not in yet, so it would read as a dip
  if (!days.length) return <p className="text-sm text-muted-foreground">Belum ada hari di periode ini.</p>
  const sum = (list: typeof days, f: (d: (typeof days)[number]) => number) => list.reduce((n, d) => n + f(d), 0)
  const rit = (d: { rit: number }) => d.rit
  const open = openDay
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <span className="flex items-baseline gap-1.5"><span className="text-3xl font-semibold tracking-tight tabular-nums">{num(sum(days, rit))}</span><span className="text-sm text-muted-foreground">rit</span></span>
          <span className="flex items-baseline gap-1.5"><span className="text-3xl font-semibold tracking-tight tabular-nums text-muted-foreground">{num(sum(days, d => d.ton), 0)}</span><span className="text-sm text-muted-foreground">ton</span></span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm" style={{ backgroundColor: ritConfig.rit.color }} />Rit</span>
            <span className="flex items-center gap-1"><span className="h-0.5 w-3 rounded" style={{ backgroundColor: ritConfig.ton.color }} />Ton</span>
          </span>
        </div>
      </div>
      <ChartContainer config={ritConfig} className="aspect-auto min-h-44 w-full flex-1">
        <ComposedChart data={days} className="cursor-pointer" onClick={e => {
          const d = days.find(x => x.label === e?.activeLabel)
          if (d) router.visit(open(d.date))
        }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={16} fontSize={11} />
          <YAxis yAxisId="rit" tickLine={false} axisLine={false} width={26} allowDecimals={false} fontSize={11} />
          <YAxis yAxisId="ton" orientation="right" tickLine={false} axisLine={false} width={34} allowDecimals={false} fontSize={11} />
          <ChartTooltip content={<ChartTooltipContent formatter={(v, name) => <><span className="text-muted-foreground">{name === 'ton' ? 'Ton' : 'Rit'}</span><span className="ml-auto font-medium tabular-nums">{num(Number(v), name === 'ton' ? 1 : 0)}</span></>} />} />
          <Bar yAxisId="rit" dataKey="rit" fill="var(--color-rit)" radius={[4, 4, 0, 0]} />
          <Line yAxisId="ton" dataKey="ton" type="monotone" stroke="var(--color-ton)" strokeWidth={2} dot={false} />
        </ComposedChart>
      </ChartContainer>
    </div>
  )
}

const trendConfig = { rit: { label: 'Rit (rata-rata 3 hari)', color: '#38bdf8' }, perTruck: { label: 'Rit per truk jalan', color: '#0369a1' } } satisfies ChartConfig

/**
 * The trend of the rit through the period (user, 2026-11-27: the busiest days are already the tall bars of the chart beside it, and no
 * comparison, those come later): the rit of each day smoothed over three days, against the period's average, and the rit each running truck
 * made, which says whether a rise is more trucks or harder-working ones; then the routes run most (user, 2026-12-07: counts, not a weekday
 * average), each with its main customer, trucks and tonnes, a name opening the route.
 */
export type RitPeak = { label: string; rit: number; customer: string | null; customerRit: number }
export type TopRoute = { id: number; company: string; code: string | null; name: string; rit: number; tonnes: number; trucks: number; customer: string | null }

export function RitSmoothed({ days: all, peak, routes, routeHref }: { days: FleetDay[]; peak: RitPeak | null; routes: TopRoute[]; routeHref: (id: number, company: string) => string }) {
  const days = all.filter(d => d.date !== today()) // today is not over
  if (days.length < 3) return <p className="py-6 text-center text-sm text-muted-foreground">Belum cukup hari di periode ini untuk melihat tren.</p>
  const avg = (list: number[]) => list.reduce((n, v) => n + v, 0) / list.length
  const points = days.map((d, i) => {
    const w = days.slice(Math.max(0, i - 2), i + 1) // this day and the two before it (fewer at the start)
    const trucks = w.reduce((n, x) => n + x.trip, 0)
    return { label: d.label, rit: +avg(w.map(x => x.rit)).toFixed(1), perTruck: trucks ? +(w.reduce((n, x) => n + x.rit, 0) / trucks).toFixed(2) : 0 }
  })
  const mean = avg(days.map(d => d.rit))
  const totalRit = all.reduce((n, d) => n + d.rit, 0)
  return (
    <div className="flex h-full flex-col gap-3">
      {peak && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <span className="flex items-baseline gap-1.5"><span className="text-3xl font-semibold tracking-tight tabular-nums">{num(peak.rit)}</span><span className="text-sm text-muted-foreground">rit terbanyak sehari · {peak.label}</span></span>
          {peak.customer && <span className="grid min-w-0"><span className="truncate text-sm font-medium">{peak.customer}</span><span className="text-xs text-muted-foreground">pelanggan terbanyak hari itu · {num(peak.customerRit)} rit</span></span>}
        </div>
      )}
      <ChartContainer config={trendConfig} className="aspect-auto min-h-52 w-full flex-1">
        <ComposedChart data={points}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} fontSize={11} />
          <YAxis yAxisId="rit" tickLine={false} axisLine={false} width={26} allowDecimals={false} fontSize={11} domain={[0, 'auto']} />
          <YAxis yAxisId="perTruck" orientation="right" tickLine={false} axisLine={false} width={30} fontSize={11} domain={[0, 'auto']} />
          <ReferenceLine yAxisId="rit" y={mean} stroke="var(--color-muted-foreground)" strokeDasharray="4 4" strokeOpacity={0.6} />
          <ChartTooltip content={<ChartTooltipContent formatter={(v, name) => <><span className="text-muted-foreground">{trendConfig[name as keyof typeof trendConfig]?.label}</span><span className="ml-auto font-medium tabular-nums">{num(Number(v), 1)}</span></>} />} />
          <Line yAxisId="rit" dataKey="rit" type="monotone" stroke="var(--color-rit)" strokeWidth={3} dot={false} />
          <Line yAxisId="perTruck" dataKey="perTruck" type="monotone" stroke="var(--color-perTruck)" strokeWidth={2} strokeDasharray="5 3" dot={false} />
        </ComposedChart>
      </ChartContainer>
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="h-1 w-4 rounded" style={{ backgroundColor: trendConfig.rit.color }} />{trendConfig.rit.label}</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ backgroundColor: trendConfig.perTruck.color }} />{trendConfig.perTruck.label}</span>
        <span className="flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-muted-foreground" />rata-rata periode</span>
      </span>
      {routes.length > 0 && (
        <div className="grid gap-2 border-t pt-3">
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Rute dengan rit terbanyak</h3>
          <ul className="grid gap-2.5">
            {routes.map((r, i) => (
              <li key={r.id} className="grid gap-1">
                <div className="flex items-baseline justify-between gap-3">
                  <Link href={routeHref(r.id, r.company)} className={cn('min-w-0 truncate text-sm hover:underline', i === 0 && 'font-semibold')}>{r.name}</Link>
                  <span className="shrink-0 tabular-nums"><b className="text-sm font-semibold">{num(r.rit)}</b> <span className="text-xs text-muted-foreground">rit · {pct(r.rit / Math.max(1, totalRit), 0, false)}</span></span>
                </div>
                <span className="h-1.5 rounded-full bg-foreground/5"><span className="block h-full rounded-full" style={{ width: `${(r.rit / routes[0].rit) * 100}%`, backgroundColor: trendConfig.rit.color }} /></span>
                <span className="truncate text-xs text-muted-foreground">{[r.customer, `${num(r.trucks)} truk`, `${num(r.tonnes, 0)} ton`].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

const SHADE = (share: number) => `color-mix(in oklch, var(--color-sky-500) ${12 + 55 * share}%, transparent)`

/**
 * How much of the fleet worked each day (user, 2026-11-26): one headline (the share of truck-days that ran, and the average
 * trucks a day), then a calendar of the dates, weeks Monday to Sunday. A date shows how many trucks ran, shaded by their share of
 * the fleet (the scale is under the headline); hovering opens the day: running, in the workshop, idle. A workshop day matters
 * because a truck that is broken is not the same as one with no work, so the headline names the workshop only when it happened.
 * The days around the period that complete its weeks are faint date-only squares, so the calendar has no empty cells.
 */
export function FleetDays({ days, detail = {} }: { days: FleetDay[]; detail?: Record<string, DayDetail> }) {
  const [open, setOpen] = useState<string | null>(null)
  if (!days.length) return <p className="text-sm text-muted-foreground">Belum ada hari di periode ini.</p>
  const sum = days.reduce<DayCount>((a, d) => ({ trip: a.trip + d.trip, workshop: a.workshop + d.workshop, idle: a.idle + d.idle }), { trip: 0, workshop: 0, idle: 0 })
  const n = total(sum) || 1
  const fleet = Math.max(1, ...days.map(d => d.trip + d.workshop + d.idle))
  const at = (date: string, by: number) => { const d = new Date(`${date}T00:00`); d.setDate(d.getDate() + by); return d.getDate() }
  const lead = (new Date(`${days[0].date}T00:00`).getDay() + 6) % 7 // Monday first
  const trail = (7 - ((lead + days.length) % 7)) % 7
  const around = (date: string, by: number) => <div key={`${date}${by}`} className="relative min-h-12 rounded-lg bg-muted/40 text-muted-foreground/60"><span className="absolute top-1 left-1.5 text-[10px] leading-none">{at(date, by)}</span></div>
  const long = (date: string) => { // written out: a browser without Indonesian locale data would say "October"
    const d = new Date(`${date}T00:00`)
    return `${['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][d.getDay()]}, ${d.getDate()} ${['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][d.getMonth()]}`
  }
  return (
    <div className="flex h-full flex-col gap-4">
      {/* a headline and one line of context; the scale is the only legend (user, 2026-11-29: too dense); rit per day is the chart's and the tooltip's */}
      <div className="grid gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="flex items-baseline gap-2"><span className="text-3xl font-semibold tracking-tight tabular-nums">{pct(sum.trip / n, 0, false)}</span><span className="text-sm text-muted-foreground">truk jalan</span></span>
          <span className="flex items-center gap-3 text-xs text-muted-foreground">
            {sum.workshop > 0 && <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-orange-500" />bengkel</span>}
            <span className="flex items-center gap-1.5">0<span className="h-2 w-14 rounded-full" style={{ backgroundImage: `linear-gradient(90deg, ${SHADE(0)}, ${SHADE(1)})` }} />{num(fleet)}</span></span>
        </div>
        <Facts text={`rata-rata ${num(sum.trip / days.length, 1)} dari ${num(fleet)} truk per hari · nganggur ${pct(sum.idle / n, 0, false)}${sum.workshop > 0 ? ` · bengkel ${pct(sum.workshop / n, 0, false)}` : ''}`} className="text-xs text-muted-foreground" />
      </div>
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="grid grid-cols-7 gap-1.5">{['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(w => <div key={w} className="text-center text-[11px] text-muted-foreground">{w}</div>)}</div>
        <div className="grid flex-1 auto-rows-fr grid-cols-7 gap-1.5">
          {Array.from({ length: lead }, (_, i) => around(days[0].date, i - lead))}
          {days.map(d => (
            <Tooltip key={d.date}>
              <TooltipTrigger render={<button type="button" onClick={() => setOpen(d.date)} className={cn('relative flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-lg border text-xs transition-shadow hover:ring-2 hover:ring-sky-400/60', d.trip === 0 && 'text-muted-foreground')}
                style={d.trip ? { backgroundColor: SHADE(d.trip / fleet), borderColor: 'transparent' } : undefined} />}>
                <span className="absolute top-1 left-1.5 text-[11px] leading-none text-foreground/60">{Number(d.date.slice(8))}</span>
                <span className="mt-1.5 text-lg leading-tight font-semibold tabular-nums">{d.trip || '–'}</span>
                {/* a day with trucks in the workshop (running or not): the count is in the tooltip */}
                {d.workshop > 0 && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-orange-500" />}
              </TooltipTrigger>
              <TooltipContent className="block w-52 max-w-none p-3">
                <div className="text-xs opacity-70">{long(d.date)}</div>
                <div className="mt-0.5 text-sm font-semibold">{d.trip} dari {d.trip + d.workshop + d.idle} truk jalan{d.rit > 0 && <span className="font-normal opacity-80"> · {d.rit} rit</span>}</div>
                <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-background/20">
                  {(Object.keys(DAY) as (keyof DayCount)[]).map(k => <span key={k} style={{ flex: d[k], backgroundColor: DAY[k][1] }} />)}
                </div>
                <dl className="mt-2 grid gap-1 text-xs">
                  {(Object.keys(DAY) as (keyof DayCount)[]).filter(k => k !== 'workshop' || d.workshop > 0).map(k => (
                    <div key={k} className="flex items-center justify-between gap-3"><dt className="flex items-center gap-1.5 opacity-80"><span className="size-2 rounded-full" style={{ backgroundColor: DAY[k][1] }} />{DAY[k][0]}</dt><dd className="font-medium tabular-nums">{d[k]}</dd></div>
                  ))}
                </dl>
              </TooltipContent>
            </Tooltip>
          ))}
          {Array.from({ length: trail }, (_, i) => around(days.at(-1)!.date, i + 1))}
        </div>
      </div>
      {open && <DayDialog day={days.find(d => d.date === open)!} detail={detail[open] ?? {}} fleet={fleet} title={long(open)} onClose={() => setOpen(null)} />}
    </div>
  )
}

/** One date opened (user, 2026-11-26): the trips with their truck, driver and route, and which trucks were in the workshop. */
/** What a truck's job did that day: it went in, came out (the day of its Keluar), did both, or stayed in since an earlier day. */
function shopEvent(w: NonNullable<DayDetail['workshop']>[number], date: string) {
  const [in_, out] = [w.since === date, w.until === date]
  if (in_ && out) return { label: 'Masuk & keluar hari ini', tone: 'bg-slate-100 text-slate-700' }
  if (in_) return { label: 'Masuk hari ini', tone: 'bg-orange-100 text-orange-800' }
  if (out) return { label: 'Keluar hari ini', tone: 'bg-emerald-100 text-emerald-800' }
  const n = w.since ? Math.round((Date.parse(date) - Date.parse(w.since)) / 86_400_000) + 1 : 0
  return { label: n > 1 ? `Hari ke-${n}` : 'Di bengkel', tone: 'bg-muted text-muted-foreground' }
}

function DayStat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="rounded-lg border bg-muted/30 px-3 py-2.5">
      <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</div>
      <div className="text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
      <div className="min-h-4 text-xs text-muted-foreground">{note}</div>
    </div>
  )
}

/**
 * One day of the fleet calendar (user, 2026-11-27: a better design, and flag the trucks that went in or came out): three figures, the
 * trucks in the workshop with what the day did to each, and the trips grouped per truck.
 */
function DayDialog({ day, detail, fleet, title, onClose }: { day: FleetDay; detail: DayDetail; fleet: number; title: string; onClose: () => void }) {
  const trips = detail.trips ?? [], shop = detail.workshop ?? []
  const total = day.trip + day.workshop + day.idle || fleet
  const tonnes = trips.reduce((t, x) => t + x.tonnes, 0)
  const went = shop.filter(w => w.since === day.date && w.until !== day.date).length, came = shop.filter(w => w.until === day.date && w.since !== day.date).length
  const trucks = [...trips.reduce((m, t) => m.set(t.truck_id, [...(m.get(t.truck_id) ?? []), t]), new Map<number, typeof trips>()).values()]
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{total} truk di armada{day.idle > 0 && ` · ${day.idle} nganggur`}</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[65vh] gap-5 overflow-auto">
          <div className="grid grid-cols-3 gap-3">
            <DayStat label="Truk jalan" value={<>{day.trip}<span className="text-sm font-normal text-muted-foreground"> / {total}</span></>} note={total ? `${num((day.trip / total) * 100, 0)}% armada` : undefined} />
            <DayStat label="Rit" value={num(day.rit)} note={tonnes > 0 ? `${num(tonnes, 1)} ton` : undefined} />
            <DayStat label="Di bengkel" value={shop.length} note={[went > 0 && `${went} masuk`, came > 0 && `${came} keluar`].filter(Boolean).join(' · ') || undefined} />
          </div>

          <section>
            <h3 className="mb-1.5 text-sm font-semibold">Di bengkel</h3>
            {shop.length === 0 ? <p className="rounded-lg bg-muted/50 px-3 py-3 text-sm text-muted-foreground">Tidak ada truk di bengkel hari ini.</p> : (
              <ul className="grid gap-1.5">{shop.map(w => {
                const e = shopEvent(w, day.date)
                return (
                  <li key={w.truck_id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <Wrench className="size-3.5 shrink-0 text-orange-500" />
                      <Link href={route('hauling.trucks.show', { company: w.company, truck: w.truck_id })} className="font-semibold hover:underline">{w.truck}</Link>
                      <span className="truncate font-mono text-xs text-muted-foreground">{w.job}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {w.ran && <span className="text-xs text-muted-foreground">tetap jalan</span>}
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', e.tone)}>{e.label}</span>
                    </span>
                  </li>
                )
              })}</ul>
            )}
          </section>

          <section>
            <h3 className="mb-1.5 text-sm font-semibold">Ritase per truk</h3>
            {trucks.length === 0 ? <p className="rounded-lg bg-muted/50 px-3 py-3 text-sm text-muted-foreground">Tidak ada truk yang jalan hari ini.</p> : (
              <ul className="grid gap-1.5">{trucks.map(list => {
                const t = list[0]
                const routes = [...new Set(list.map(x => x.route).filter(Boolean))]
                const drivers = [...new Map(list.map(x => [x.driver_id, x.driver])).entries()] // every driver of the day, not only the first trip's
                return (
                  <li key={t.truck_id} className="rounded-lg border px-3 py-2 text-sm">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate">
                        <Link href={route('hauling.trucks.show', { company: t.company, truck: t.truck_id })} className="font-semibold hover:underline">{t.truck}</Link>
                        <span className="text-muted-foreground"> · {drivers.map(([id, name], i) => <span key={id ?? i}>{i > 0 && ', '}{id ? <Link href={route('hauling.drivers.show', { company: t.company, contact: id })} className="hover:underline">{name}</Link> : '–'}</span>)}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-muted-foreground"><b className="font-semibold text-foreground">{list.length} rit</b> · {num(list.reduce((n, x) => n + x.tonnes, 0), 1)} ton</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      <span>{routes.join(', ') || '–'}</span>
                      {list.map(x => <Link key={x.id} href={route('hauling.trips.show', { company: x.company, trip: x.id })} className="font-mono text-primary hover:underline">{x.number}{drivers.length > 1 && x.driver && <span className="font-sans text-muted-foreground"> ({x.driver.replace(/^\[.*?\]\s*/, '')})</span>}</Link>)}
                    </div>
                  </li>
                )
              })}</ul>
            )}
          </section>
        </div>
        <DialogFooter>
          <Button variant="outline" render={<Link href={openDay(day.date, trips[0]?.company)} />}>Semua surat tugas hari ini <ArrowRight /></Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const AGE_TONE: Record<string, string> = { current: '#94a3b8', d30: '#fbbf24', d60: '#f97316', d90: '#ef4444', older: '#991b1b' }

const SEGMENT = 'flex min-w-1.5 items-center justify-center overflow-hidden rounded-md px-1 text-[11px] font-semibold whitespace-nowrap'

/**
 * What customers owe today, in one card (user, 2026-11-27: the aging card and the per-company card said the same thing twice; then drawn
 * better): a tick per company decides which are counted (as in the Pendapatan chart); the total with what is late and the potong still to
 * take; one bar split by how late with each bucket's rupiah under it; then each company as a bar split the same way (its length against
 * the biggest company), and the accounts that owe most past their due date. A company's name opens its own receivables page.
 */
export function Receivables({ companies, aging, ages, overdue, companyHref, contactHref }: {
  companies: { code: string; name: string; receivable: number; overdue: number; potong: number }[]
  aging: AgingRow[]; ages: Record<string, string>
  overdue: { company: string; contact: string; ic: boolean; docs: number; late: number; open: number }[]
  companyHref: (code: string) => string; contactHref: (contact: string) => string
}) {
  const [on, setOn] = useState<string[]>(() => companies.map(c => c.code))
  const shade = (code: string) => SHADES[companies.findIndex(c => c.code === code) % SHADES.length]
  const keys = Object.keys(ages)
  const rowOf = (code: string) => aging.find(r => String(r.code) === code)
  const bucketsOf = (code: string) => keys.map(k => Number(rowOf(code)?.[k] ?? 0))
  const picked = companies.filter(c => on.includes(c.code))
  const sum = (k: 'receivable' | 'overdue' | 'potong') => picked.reduce((n, c) => n + c[k], 0)
  const open = sum('receivable'), late = sum('overdue'), potong = sum('potong')
  const total = keys.map((_, i) => picked.reduce((n, c) => n + bucketsOf(c.code)[i], 0))
  const all = total.reduce((n, v) => n + v, 0)
  const share = (v: number) => (all ? pct(v / all, 0, false) : '–')
  const biggest = Math.max(1, ...companies.map(c => c.receivable))
  const ink = (k: string) => (k === 'current' || k === 'd30' ? '#1e293b' : '#fff')
  return (
    <div className="grid gap-x-8 gap-y-5 lg:grid-cols-5">
      <div className="grid content-start gap-3 lg:col-span-3">
        {/* the total is not period-bound: a "hari ini" badge says so; what needs attention sits under it as chips */}
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-2xl font-semibold tracking-tight tabular-nums">{jt(open)}</span>
            <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">terbuka · hari ini</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {late > 0 ? <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-1 text-xs font-medium text-red-700 tabular-nums">
              <Clock className="size-3.5" /><b className="font-semibold">{jt(late)}</b> lewat jatuh tempo · {pct(late / Math.max(1, open), 0, false)}</span>
              : <span className="text-xs text-muted-foreground">{open === 0 ? 'tidak ada piutang' : 'belum ada yang lewat jatuh tempo'}</span>}
            {potong > 0 && (
              <Link href={route('owner.deductions')} title="Potong gaji yang belum dipotong dari slip, settlement atau komisi; buka Potongan"
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800 tabular-nums transition-colors hover:bg-amber-200">
                <Scissors className="size-3.5" /><b className="font-semibold">{jt(potong)}</b> potong belum terpotong<ArrowRight className="size-3" />
              </Link>
            )}
          </div>
        </div>
        <div className="flex h-6 gap-0.5">
          {all === 0 && <div className="flex flex-1 items-center rounded-md bg-muted/60 px-3 text-xs text-muted-foreground">tidak ada piutang terbuka</div>}
          {keys.map((k, i) => total[i] > 0 && (
            <div key={k} className={SEGMENT} title={`${ages[k]} · ${jt(total[i])}`} style={{ flexGrow: total[i], flexBasis: 0, backgroundColor: AGE_TONE[k], backgroundImage: SHEEN, color: ink(k) }}>{total[i] / all > 0.08 && share(total[i])}</div>
          ))}
        </div>
        {/* a bucket nobody is in only clutters */}
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
          {keys.map((k, i) => total[i] > 0 && (
            <li key={k} className="flex items-center gap-1.5 text-muted-foreground"><span className="size-2 rounded-full" style={{ backgroundColor: AGE_TONE[k] }} />{ages[k]} <b className="font-semibold text-foreground tabular-nums">{jt(total[i])}</b></li>
          ))}
        </ul>
        <ul className="grid gap-0.5 border-t pt-2">
          {companies.map(c => {
            const active = on.includes(c.code)
            const parts = bucketsOf(c.code)
            return (
              <li key={c.code} className={cn('grid grid-cols-[1.25rem_7rem_minmax(0,1fr)_6rem_5rem] items-center gap-3 py-1 transition-opacity', !active && 'opacity-45')}
                title={`${c.name}: ${keys.map((k, i) => `${ages[k]} ${jt(parts[i])}`).join(', ')}${c.potong > 0 ? ` · potong ${jt(c.potong)}` : ''}`}>
                <button type="button" aria-pressed={active} aria-label={`${active ? 'Keluarkan' : 'Masukkan'} ${c.name}`} onClick={() => setOn(active ? on.filter(x => x !== c.code) : [...on, c.code])}
                  className="grid size-5 place-items-center rounded-full transition-colors" style={active ? { backgroundColor: shade(c.code)[0], color: shade(c.code)[1] } : { boxShadow: 'inset 0 0 0 1.5px var(--border)' }}>
                  {active && <Check className="size-3" strokeWidth={3} />}
                </button>
                <Link href={companyHref(c.code)} className="truncate text-sm font-medium hover:underline">{c.name}</Link>
                <span className="h-2">
                  <span className="flex h-full gap-px overflow-hidden rounded-full" style={{ width: `${Math.max(2, (c.receivable / biggest) * 100)}%` }}>
                    {keys.map((k, i) => parts[i] > 0 && <span key={k} style={{ flexGrow: parts[i], flexBasis: 0, backgroundColor: AGE_TONE[k] }} />)}
                  </span>
                </span>
                <span className="text-right text-sm font-semibold tabular-nums">{jt(c.receivable)}</span>
                <span className={cn('text-right text-xs tabular-nums', c.overdue > 0 ? 'font-medium text-red-600' : 'text-muted-foreground')}>{c.receivable === 0 ? '–' : c.overdue > 0 ? `${pct(c.overdue / c.receivable, 0, false)} lewat` : 'lancar'}</span>
              </li>
            )
          })}
        </ul>
      </div>
      <OverdueList bare items={overdue.filter(o => on.includes(o.company))} href={contactHref} />
    </div>
  )
}

export type CustomerIncome = { id: number; company: string; name: string; trips: number; income: number }

const MAX_CUSTOMERS = 4
const REST_COLOR = '#cbd5e1'

/**
 * Who the period's Hauling income came from (user, 2026-12-07: tidier, just the share): a donut of the income by customer, total in
 * the middle, and beside it one line per customer (its income, share and rit), biggest first. Past four the rest is one "Lainnya" slice.
 * A name opens that customer's page, where its routes, trucks and piutang are.
 */
export function TopCustomers({ rows, href }: { rows: CustomerIncome[]; href: (id: number, company: string) => string }) {
  const all = rows.reduce((n, r) => n + r.income, 0)
  if (all === 0) return <p className="py-6 text-center text-sm text-muted-foreground">belum ada pendapatan di periode ini</p>
  const shown = rows.length > MAX_CUSTOMERS + 1 ? rows.slice(0, MAX_CUSTOMERS) : rows // a single leftover keeps its name
  const rest = rows.slice(shown.length)
  const slices = [
    ...shown.map((r, i) => ({ key: String(r.id), id: r.id as number | null, company: r.company, name: r.name, income: r.income, trips: r.trips, color: SHADES[i][0] })),
    ...(rest.length ? [{ key: 'rest', id: null, company: '', name: `Lainnya (${rest.length} pelanggan)`, income: rest.reduce((n, r) => n + r.income, 0), trips: rest.reduce((n, r) => n + r.trips, 0), color: REST_COLOR }] : []),
  ]
  return (
    <div className="grid items-center gap-6 sm:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="relative mx-auto size-52">
        <ChartContainer config={{}} className="aspect-square size-full">
          <PieChart>
            <ChartTooltip content={<ChartTooltipContent hideLabel formatter={(v, _n, item) => <><span className="text-muted-foreground">{item.payload.name}</span><span className="ml-auto font-medium tabular-nums">{jt(Number(v))}</span></>} />} />
            <Pie data={slices} dataKey="income" nameKey="name" innerRadius="70%" outerRadius="100%" stroke="var(--background)" strokeWidth={2} isAnimationActive={false}>
              {slices.map(s => <Cell key={s.key} fill={s.color} />)}
            </Pie>
          </PieChart>
        </ChartContainer>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="text-lg font-semibold tracking-tight tabular-nums">{jt(all)}</span>
          <span className="text-xs text-muted-foreground">{num(rows.length)} pelanggan</span>
        </div>
      </div>
      <ul className="grid gap-3">
        {slices.map(s => (
          <li key={s.key} className="grid gap-0.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                {s.id ? <Link href={href(s.id, s.company)} className="truncate text-sm font-medium hover:underline">{s.name}</Link> : <span className="truncate text-sm text-muted-foreground">{s.name}</span>}
              </span>
              <span className="shrink-0 tabular-nums"><b className="text-sm font-semibold">{jt(s.income)}</b> <span className="text-xs text-muted-foreground">{pct(s.income / all, 0, false)}</span></span>
            </div>
            <span className="pl-[1.125rem] text-xs text-muted-foreground tabular-nums">{num(s.trips)} rit</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export type CostLine = { label: string; amount: number; company: string }

/**
 * Where the period's costs went (user, 2026-11-28): the Biaya of the chart opened up, one line per cost, biggest first, with the
 * company that bears it and its share; the small ones past eight are summed. A line opens that company's Laba Rugi.
 */
export function CostBreakdown({ costs, href }: { costs: CostLine[]; href: (code: string) => string }) {
  const all = costs.reduce((n, c) => n + c.amount, 0)
  if (all === 0) return <p className="py-6 text-center text-sm text-muted-foreground">belum ada biaya di periode ini</p>
  const shown = costs.slice(0, 8), rest = costs.slice(8).reduce((n, c) => n + c.amount, 0)
  const biggest = costs[0].amount
  return (
    <div className="grid gap-3">
      <div className="flex items-baseline gap-2"><span className="text-2xl font-semibold tracking-tight tabular-nums">{jt(all)}</span><span className="text-xs text-muted-foreground">biaya · {pct(costs[0].amount / all, 0, false)} dari {costs[0].label}</span></div>
      <ul className="grid gap-1">
        {shown.map(c => (
          <li key={`${c.company}-${c.label}`} className="grid grid-cols-[2rem_minmax(0,1fr)_5rem_2.5rem] items-center gap-x-3 gap-y-0.5 py-0.5 text-sm">
            <Co code={c.company} />
            <Link href={href(c.company)} className="truncate hover:underline">{c.label}</Link>
            <span className="text-right font-semibold tabular-nums">{jt(c.amount)}</span>
            <span className="text-right text-xs text-muted-foreground tabular-nums">{pct(c.amount / all, 0, false)}</span>
            <span className="col-span-4 -mt-0.5 h-1 rounded-full bg-foreground/5"><span className="block h-full rounded-full bg-slate-400" style={{ width: `${Math.max(1.5, (c.amount / biggest) * 100)}%` }} /></span>
          </li>
        ))}
        {rest > 0 && <li className="flex justify-between border-t pt-1.5 text-xs text-muted-foreground"><span>{costs.length - 8} lainnya</span><span className="tabular-nums">{jt(rest)} · {pct(rest / all, 0, false)}</span></li>}
      </ul>
    </div>
  )

}
type VersusItem = { code: string; name: string; companies: Record<string, { sales: number; margin: number }> }
export type Versus = { choices: { value: string; label: string; short: string }[]; base: VersusItem; items: VersusItem[] }
type Sales = { code: string; name: string; sales: number; margin: number }
type Figures3 = { sales: number; cost: number; margin: number }

/** This period first, then what it is compared with: one colour each, shared by the chips, the bars and the dots in the table. */
const VERSUS_COLORS = ['#0369a1', '#7dd3fc', '#a5b4fc', '#fcd34d', '#cbd5e1']
const MAX_VERSUS = 4

/** A list to choose from with a search box on top (user, 2026-11-30): it filters by what is typed in the label and says when nothing matches. */
function Searchable<T extends { label: string }>({ items, hint, children }: { items: T[]; hint: string; children: (item: T) => ReactNode }) {
  const [q, setQ] = useState('')
  const shown = items.filter(i => i.label.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <>
      <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari periode…" aria-label="Cari periode" className="h-8" />
      <p className="px-2 py-1 text-xs text-muted-foreground">{hint}</p>
      {shown.map(children)}
      {!shown.length && <p className="px-2 py-3 text-center text-sm text-muted-foreground">Tidak ada yang cocok.</p>}
    </>
  )
}

/**
 * This period against others (user, 2026-11-29: "am I doing better?", the ones to compare with picked by the owner, by default the one just
 * before, up to four): the total pendapatan, biaya and laba as grouped bars, one bar per period, and each company's figures with the change
 * against every period picked, in that period's colour. Biaya is pendapatan − laba, as the chart counts it, and a rise in it is red. Laba
 * shows its change in rupiah: next to zero a percentage says nothing. The pick is in the address (`?banding=`), so a reload keeps it.
 */
export function VersusPrevious({ companies, versus }: { companies: Sales[]; versus: Versus }) {
  const picked = versus.items.map(i => i.code)
  const go = (query: Record<string, string>) => router.get(window.location.pathname, { ...Object.fromEntries(new URLSearchParams(window.location.search)), ...query },
    { preserveScroll: true, preserveState: true, replace: true, only: ['versus'] })
  const pick = (codes: string[]) => go({ banding: codes.join(',') })
  const others = versus.choices.filter(o => o.value !== versus.base.code)
  const figures = (get: (c: Sales) => { sales: number; margin: number }): Figures3 => {
    const sales = companies.reduce((n, c) => n + get(c).sales, 0), margin = companies.reduce((n, c) => n + get(c).margin, 0)
    return { sales, cost: sales - margin, margin }
  }
  const was = (code: string, c: Sales) => versus.items.find(i => i.code === code)?.companies[c.code] ?? { sales: 0, margin: 0 }
  const series = [{ key: 's0', name: versus.base.name, ...figures(c => versus.base.companies[c.code] ?? { sales: 0, margin: 0 }) }, ...versus.items.map((i, k) => ({ key: `s${k + 1}`, name: i.name, ...figures(c => was(i.code, c)) }))]
  const config = Object.fromEntries(series.map((x, k) => [x.key, { label: x.name, color: VERSUS_COLORS[k] }])) satisfies ChartConfig
  const data = [['Pendapatan', 'sales'], ['Biaya', 'cost'], ['Laba', 'margin']].map(([metric, key]) => ({ metric, ...Object.fromEntries(series.map(x => [x.key, x[key as keyof Figures3]])) }))
  const dot = (k: number) => <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: VERSUS_COLORS[k] }} />
  // a value with its change against each period compared with, each marked by that period's dot
  const cell = (value: number, then: (code: string) => number, kind: 'sales' | 'cost' | 'margin', strong?: boolean) => (
    <td className="py-2 text-right align-top">
      <div className={cn('tabular-nums', strong && 'font-semibold', kind === 'margin' && value < 0 && 'text-red-600')}>{jt(value)}</div>
      <div className="mt-0.5 flex flex-col items-end gap-0.5">
        {versus.items.map((i, k) => <span key={i.code} className="inline-flex items-center gap-1.5">{dot(k + 1)}<Change now={value} before={then(i.code)} money={kind === 'margin'} lowerIsBetter={kind === 'cost'} /></span>)}
      </div>
    </td>
  )
  const row = (key: string, label: ReactNode, mine: Figures3, theirs: (code: string) => Figures3, strong?: boolean) => (
    <tr key={key} className={cn('border-b last:border-0', strong && 'border-t-2 bg-muted/40')}>
      <td className={cn('px-1 py-2 align-top', strong && 'font-semibold')}>{label}</td>
      {cell(mine.sales, c => theirs(c).sales, 'sales', strong)}{cell(mine.cost, c => theirs(c).cost, 'cost', strong)}{cell(mine.margin, c => theirs(c).margin, 'margin', strong)}
    </tr>
  )
  const of = (f: { sales: number; margin: number }): Figures3 => ({ sales: f.sales, cost: f.sales - f.margin, margin: f.margin })
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <Popover>
          <PopoverTrigger render={<Button variant="outline" size="sm" className="gap-1.5 font-medium" />}>{dot(0)}{versus.base.name}<ChevronDown /></PopoverTrigger>
          <PopoverContent align="start" className="max-h-72 w-72 gap-1 overflow-y-auto p-2">
            <Searchable items={versus.choices} hint="Periode yang dilihat.">
              {o => (
                <button key={o.value} type="button" onClick={() => go({ dasar: o.value })} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted">
                  <span className="grid size-4 shrink-0 place-items-center">{o.value === versus.base.code && <Check className="size-4" />}</span><span className="min-w-0 flex-1 truncate">{o.label}</span>
                </button>
              )}
            </Searchable>
          </PopoverContent>
        </Popover>
        <span className="text-muted-foreground">dibanding</span>
        {versus.items.map((i, k) => <span key={i.code} className="flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5">{dot(k + 1)}{i.name}</span>)}
        <Popover>
          <PopoverTrigger render={<Button variant="outline" size="sm" />}>Pilih periode <ChevronDown /></PopoverTrigger>
          <PopoverContent align="start" className="max-h-72 w-72 gap-1 overflow-y-auto p-2">
            <Searchable items={others} hint={`Sampai ${MAX_VERSUS} sekaligus.`}>
              {o => {
                const on = picked.includes(o.value), locked = (on && picked.length === 1) || (!on && picked.length >= MAX_VERSUS)
                return (
                  <label key={o.value} className={cn('flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted', locked && 'cursor-not-allowed opacity-50')}>
                    <Checkbox checked={on} disabled={locked} onCheckedChange={() => pick(on ? picked.filter(c => c !== o.value) : [...picked, o.value])} />
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  </label>
                )
              }}
            </Searchable>
          </PopoverContent>
        </Popover>
      </div>
      <div className="grid gap-x-8 gap-y-5 lg:grid-cols-5">
        <ChartContainer config={config} className="aspect-auto h-64 w-full lg:col-span-2">
          <BarChart data={data} barCategoryGap="18%" barGap={2}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="metric" tickLine={false} axisLine={false} fontSize={12} />
            <YAxis tickLine={false} axisLine={false} width={44} fontSize={11} tickFormatter={v => `${num(v / 1e6, 1)} jt`} />
            <ReferenceLine y={0} stroke="var(--color-muted-foreground)" strokeOpacity={0.5} />
            <ChartTooltip cursor={{ fill: 'var(--muted)', opacity: 0.5 }} content={<ChartTooltipContent hideLabel={false} formatter={(v, name) => <>
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: config[name as keyof typeof config]?.color }} />
              <span className="text-muted-foreground">{config[name as keyof typeof config]?.label}</span><span className="ml-auto font-medium tabular-nums">{jt(Number(v))}</span></>} />} />
            {series.map(x => <Bar key={x.key} dataKey={x.key} fill={`var(--color-${x.key})`} radius={[3, 3, 0, 0]} />)}
          </BarChart>
        </ChartContainer>
        <table className="w-full self-start text-sm lg:col-span-3">
          <thead><tr className="border-b text-xs text-muted-foreground"><th className="px-1 py-1.5 text-left font-medium">Perusahaan</th><th className="py-1.5 text-right font-medium">Pendapatan</th><th className="py-1.5 text-right font-medium">Biaya</th><th className="py-1.5 text-right font-medium">Laba</th></tr></thead>
          <tbody>
            {companies.map(c => row(c.code, <span className="flex items-center gap-2"><Co code={c.code} />{c.name}</span>, of(versus.base.companies[c.code] ?? { sales: 0, margin: 0 }), code => of(was(code, c))))}
            {row('total', 'Total', series[0], code => series[1 + picked.indexOf(code)], true)}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** How late, in the same steps as the aging buckets: up to 30 days amber, to 60 orange, beyond red. */
const LATE = (days: number) => (days > 60 ? 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300' : days > 30 ? 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300')

/**
 * The accounts that owe most past their due date, one line each (user, 2026-11-27: compact): company chip, name, how late in the aging
 * colours, the amount. The code, documents and whether it is between companies are on hover. A row opens that account's Piutang.
 */
export function OverdueList({ items, href, bare }: { items: { company: string; contact: string; ic: boolean; docs: number; late: number; open: number }[]; href: (contact: string) => string; bare?: boolean }) {
  const rows = items.slice(0, 5)
  return (
    <section className={cn('grid content-start gap-1 lg:col-span-2', !bare && 'border-t pt-4')}>
      <h3 className="mb-1 text-sm font-medium">Lewat jatuh tempo terbesar</h3>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">Tidak ada piutang lewat jatuh tempo.</p> : (
        <ul className="grid gap-0.5">{rows.map(r => {
          const [, code, name] = r.contact.match(/^\[(.+?)\]\s*(.*)$/) ?? [null, null, r.contact]
          return (
            <li key={`${r.company}|${r.contact}`}>
              <Link href={href(r.contact)} title={`${code ? `${code} · ` : ''}${r.docs} dokumen${r.ic ? ' · antarperusahaan' : ''}`}
                className="-mx-2 grid grid-cols-[auto_minmax(0,1fr)_auto_5rem] items-center gap-3 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-muted/60">
                <Co code={r.company} />
                <span className="truncate font-medium">{name}{r.ic && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">internal</span>}</span>
                <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap', LATE(r.late))}>{r.late} hari</span>
                <span className="text-right font-semibold tabular-nums">{jt(r.open)}</span>
              </Link>
            </li>
          )
        })}</ul>
      )}
    </section>
  )
}
