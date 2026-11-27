// The charts of Ringkasan (not a page). Colours: one per company as its badge; jalan / bengkel / nganggur as Status Truk.
import { Link, router } from '@inertiajs/react'
import { ArrowRight, Check, Wrench } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { jt, num, pct, rp, today } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Co } from './parts'

export type CompanyFigure = { code: string; name: string; sales: number; margin: number }
export type FleetRow = { truck_id: number; truck: string; partner: string | null; trips: number; profit: number; income: number; days: DayCount }
export type DayCount = { trip: number; workshop: number; idle: number }
export type FleetDay = DayCount & { date: string; label: string; rit: number }
/** What one date holds: its finished trips, and the trucks with a Bengkel job open (`ran` = it also made a trip that day). */
export type DayDetail = {
  trips?: { id: number; number: string; truck_id: number; truck: string | null; driver_id: number | null; driver: string | null; route: string | null; tonnes: number }[]
  workshop?: { truck_id: number; truck: string | null; job: string; since: string | null; until: string | null; ran: boolean }[]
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
          {partnerProfit !== 0 && <li className="h-[2.125rem] pt-1 pl-5">{on.includes('HL') && (() => {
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


const ritConfig = { rit: { label: 'Rit', color: '#7dd3fc' }, ton: { label: 'Ton', color: '#0369a1' } } satisfies ChartConfig

/**
 * Rit and tonnes per day of the period (user, 2026-11-27: instead of the best and worst trucks, which Kinerja Truk has; the line is the
 * tonnes, not an average): both totals, whether the last week ran above or below the week before (in rit), bars of rit with the tonnes as
 * a line on its own axis, and the three busiest days. A bar or a busy day opens that day's trips. The chart stretches to the height of the
 * card beside it.
 */
export function RitTrend({ days: all, tonnes }: { days: FleetDay[]; tonnes: Record<string, number> }) {
  const days = all.filter(d => d.date !== today()).map(d => ({ ...d, ton: tonnes[d.date] ?? 0 })) // today is not over: its trips are not in yet, so it would read as a dip
  if (!days.length) return <p className="text-sm text-muted-foreground">Belum ada hari di periode ini.</p>
  const sum = (list: typeof days, f: (d: (typeof days)[number]) => number) => list.reduce((n, d) => n + f(d), 0)
  const rit = (d: { rit: number }) => d.rit
  const last = days.slice(-7), before = days.slice(-14, -7)
  const change = before.length === 7 && last.length === 7 && sum(before, rit) > 0 ? sum(last, rit) / sum(before, rit) - 1 : null
  const busiest = [...days].sort((x, y) => y.rit - x.rit || y.ton - x.ton).slice(0, 3)
  const open = (date: string) => route('hauling.trips.index', { company: 'HL', tab: 'done', view: 'range', from: date, to: date })
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <span className="flex items-baseline gap-1.5"><span className="text-3xl font-semibold tracking-tight tabular-nums">{num(sum(days, rit))}</span><span className="text-sm text-muted-foreground">rit</span></span>
          <span className="flex items-baseline gap-1.5"><span className="text-3xl font-semibold tracking-tight tabular-nums text-muted-foreground">{num(sum(days, d => d.ton), 0)}</span><span className="text-sm text-muted-foreground">ton</span></span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {change !== null && (
            <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium tabular-nums', change >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700')}>
              {change >= 0 ? '▲' : '▼'} {pct(Math.abs(change), 0, false)} <span className="font-normal opacity-80">rit 7 hari terakhir vs 7 sebelumnya</span>
            </span>
          )}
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
      <div className="grid gap-2 border-t pt-3">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Hari tersibuk</h3>
        <ul className="grid grid-cols-3 gap-2">
          {busiest.map((d, i) => (
            <li key={d.date}>
              <Link href={open(d.date)} className="grid gap-0.5 rounded-lg border px-3 py-2 transition-colors hover:bg-muted/60">
                <span className="flex items-center justify-between text-xs text-muted-foreground"><span>{d.label}</span><span className="tabular-nums">#{i + 1}</span></span>
                <span className="text-lg font-semibold tabular-nums">{num(d.rit)} <span className="text-xs font-normal text-muted-foreground">rit</span></span>
                <span className="text-xs text-muted-foreground tabular-nums">{num(d.ton, 0)} ton · {d.trip} truk</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

const WEEKDAY = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

/**
 * The trend of the rit through the period (user, 2026-11-27: in place of the driver list): the second half of the days against the first,
 * in rit and in tonnes (halves of equal length, so it reads for a half-month as for a month); each week (Monday to Sunday, the first and last
 * possibly part weeks) with its rit and tonnes and the change from the week before; and the average rit of each weekday, to see which are slow.
 */
export function RitWeeks({ days: all, tonnes }: { days: FleetDay[]; tonnes: Record<string, number> }) {
  const days = all.filter(d => d.date !== today()).map(d => ({ ...d, ton: tonnes[d.date] ?? 0 }))
  if (days.length < 2) return <p className="py-6 text-center text-sm text-muted-foreground">Belum cukup hari di periode ini untuk melihat tren.</p>
  type D = (typeof days)[number]
  const sum = (list: D[], f: (d: D) => number) => list.reduce((n, d) => n + f(d), 0)
  const half = Math.floor(days.length / 2)
  const [first, second] = [days.slice(days.length - 2 * half, days.length - half), days.slice(days.length - half)]
  const span = (list: D[]) => (list.length === 1 ? list[0].label : `${list[0].label}–${list.at(-1)?.label}`)
  const move = (f: (d: D) => number) => (sum(first, f) > 0 ? sum(second, f) / sum(first, f) - 1 : null)
  const weekOf = (date: string) => { const d = new Date(`${date}T00:00`); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` }
  const weeks = [...days.reduce((m, d) => m.set(weekOf(d.date), [...(m.get(weekOf(d.date)) ?? []), d]), new Map<string, D[]>()).values()]
  const mostWeek = Math.max(1, ...weeks.map(w => sum(w, d => d.rit)))
  const perDay = (w: D[]) => sum(w, d => d.rit) / w.length
  const byDow = WEEKDAY.map((name, i) => { const list = days.filter(d => (new Date(`${d.date}T00:00`).getDay() + 6) % 7 === i); return { name, avg: list.length ? sum(list, d => d.rit) / list.length : null } })
  const mostDow = Math.max(1, ...byDow.map(d => d.avg ?? 0))
  const Move = ({ v, label }: { v: number | null; label: string }) => (
    <div className={cn('rounded-lg px-3 py-2', v === null ? 'bg-muted/40' : v >= 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700')}>
      <div className="text-xs opacity-80">{label}</div>
      <div className="text-2xl font-semibold tracking-tight tabular-nums">{v === null ? '–' : `${v >= 0 ? '▲' : '▼'} ${pct(Math.abs(v), 0, false)}`}</div>
    </div>
  )
  return (
    <div className="flex h-full flex-col gap-4">
      <div>
        <div className="grid grid-cols-2 gap-2"><Move v={move(d => d.rit)} label="Rit" /><Move v={move(d => d.ton)} label="Ton" /></div>
        <p className="mt-1.5 text-xs text-muted-foreground">{span(second)} dibanding {span(first)}</p>
      </div>
      <div className="grid gap-1.5">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Per minggu</h3>
        <ul className="grid gap-2">
          {weeks.map((w, i) => {
            const prev = weeks[i - 1]
            const delta = prev && prev.length >= 3 ? perDay(w) / perDay(prev) - 1 : null // per day, so a part week is fair against a whole one; a one- or two-day week is too little to compare with
            return (
              <li key={w[0].date} className="grid gap-1">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span>{span(w)}{w.length < 7 && <span className="ml-1.5 text-xs text-muted-foreground">{w.length} hari</span>}</span>
                  <span className="flex items-baseline gap-2 tabular-nums"><span><b className="font-semibold">{num(sum(w, d => d.rit))}</b> <span className="text-xs text-muted-foreground">rit · {num(sum(w, d => d.ton), 0)} ton</span></span>
                    {delta !== null && <span className={cn('w-10 text-right text-xs font-medium', delta >= 0 ? 'text-emerald-700' : 'text-red-600')} title="dibanding minggu sebelumnya, per hari">{delta >= 0 ? '▲' : '▼'}{pct(Math.abs(delta), 0, false)}</span>}</span>
                </div>
                <span className="h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-sky-400" style={{ width: `${(sum(w, d => d.rit) / mostWeek) * 100}%` }} /></span>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="mt-auto grid gap-1.5 border-t pt-3">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Rit menurut hari</h3>
        <div className="grid grid-cols-7 items-end gap-1.5">
          {byDow.map(d => (
            <div key={d.name} className="grid justify-items-center gap-1 text-xs text-muted-foreground" title={d.avg === null ? undefined : `rata-rata ${num(d.avg, 1)} rit`}>
              <span className="tabular-nums text-foreground">{d.avg === null ? '–' : num(d.avg, 1)}</span>
              <span className="flex h-12 w-full items-end"><span className="w-full rounded-t bg-sky-300" style={{ height: `${((d.avg ?? 0) / mostDow) * 100}%`, minHeight: d.avg ? 3 : 0 }} /></span>
              <span>{d.name}</span>
            </div>
          ))}
        </div>
      </div>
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
  const rit = days.reduce((n, d) => n + d.rit, 0)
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
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <div className="flex items-baseline gap-2"><span className="text-3xl font-semibold tracking-tight tabular-nums">{pct(sum.trip / n, 0, false)}</span><span className="text-sm text-muted-foreground">truk jalan</span></div>
          <div className="text-xs text-muted-foreground">rata-rata {num(sum.trip / days.length, 1)} dari {num(fleet)} truk per hari · {num(rit)} rit</div>
        </div>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span>Nganggur <b className="font-semibold text-foreground tabular-nums">{pct(sum.idle / n, 0, false)}</b></span>
          {sum.workshop > 0 && <span className="flex items-center gap-1"><span className="size-1.5 rounded-full bg-orange-500" />Bengkel <b className="font-semibold text-foreground tabular-nums">{pct(sum.workshop / n, 0, false)}</b></span>}
          <span className="flex items-center gap-1.5">0<span className="h-2 w-16 rounded-full" style={{ backgroundImage: `linear-gradient(90deg, ${SHADE(0)}, ${SHADE(1)})` }} />{num(fleet)}</span>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="grid grid-cols-7 gap-1.5">{['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(w => <div key={w} className="text-center text-[11px] text-muted-foreground">{w}</div>)}</div>
        <div className="grid flex-1 auto-rows-fr grid-cols-7 gap-1.5">
          {Array.from({ length: lead }, (_, i) => around(days[0].date, i - lead))}
          {days.map(d => (
            <Tooltip key={d.date}>
              <TooltipTrigger render={<button type="button" onClick={() => setOpen(d.date)} className={cn('relative flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-lg border text-xs transition-shadow hover:ring-2 hover:ring-sky-400/60', d.trip === 0 && 'text-muted-foreground')}
                style={d.trip ? { backgroundColor: SHADE(d.trip / fleet), borderColor: 'transparent' } : undefined} />}>
                <span className="absolute top-1 left-1.5 text-[10px] leading-none opacity-70">{Number(d.date.slice(8))}</span>
                <span className="mt-2 text-base leading-tight font-semibold tabular-nums">{d.trip || '–'}</span>
                <span className="text-[10px] leading-tight tabular-nums opacity-70">{d.rit ? `${d.rit} rit` : ''}</span>
                {/* the days behind the headline's Bengkel %: trucks in the workshop that day and not running */}
                {d.workshop > 0 && <span className="absolute top-1 right-1 flex items-center gap-0.5 rounded-full bg-orange-500 px-1 py-px text-[9px] leading-none font-semibold text-white"><Wrench className="size-2.5" />{d.workshop}</span>}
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
                      <Link href={route('hauling.trucks.show', { company: 'HL', truck: w.truck_id })} className="font-semibold hover:underline">{w.truck}</Link>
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
                        <Link href={route('hauling.trucks.show', { company: 'HL', truck: t.truck_id })} className="font-semibold hover:underline">{t.truck}</Link>
                        <span className="text-muted-foreground"> · {drivers.map(([id, name], i) => <span key={id ?? i}>{i > 0 && ', '}{id ? <Link href={route('hauling.drivers.show', { company: 'HL', contact: id })} className="hover:underline">{name}</Link> : '–'}</span>)}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-muted-foreground"><b className="font-semibold text-foreground">{list.length} rit</b> · {num(list.reduce((n, x) => n + x.tonnes, 0), 1)} ton</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      <span>{routes.join(', ') || '–'}</span>
                      {list.map(x => <Link key={x.id} href={route('hauling.trips.show', { company: 'HL', trip: x.id })} className="font-mono text-primary hover:underline">{x.number}{drivers.length > 1 && x.driver && <span className="font-sans text-muted-foreground"> ({x.driver.replace(/^\[.*?\]\s*/, '')})</span>}</Link>)}
                    </div>
                  </li>
                )
              })}</ul>
            )}
          </section>
        </div>
        <DialogFooter>
          <Button variant="outline" render={<Link href={route('hauling.trips.index', { company: 'HL', tab: 'done', view: 'range', from: day.date, to: day.date })} />}>Semua surat tugas hari ini <ArrowRight /></Button>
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
    <div className="grid gap-6">
      <div className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <div>
            <div className="text-xs text-muted-foreground">Piutang terbuka · hari ini</div>
            <div className="text-3xl font-semibold tracking-tight tabular-nums">{jt(open)}</div>
          </div>
          <div className="grid justify-items-end gap-0.5 text-sm">
            {late > 0 ? <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-medium text-red-700 tabular-nums">{jt(late)} lewat jatuh tempo · {pct(late / Math.max(1, open), 0, false)}</span>
              : <span className="text-xs text-muted-foreground">{open === 0 ? 'tidak ada piutang' : 'belum ada yang lewat jatuh tempo'}</span>}
            {potong > 0 && <span className="text-xs text-muted-foreground tabular-nums">potong {jt(potong)} belum terpotong</span>}
          </div>
        </div>
        <div className="flex h-9 gap-0.5">
          {all === 0 && <div className="flex flex-1 items-center rounded-md bg-muted/60 px-3 text-xs text-muted-foreground">tidak ada piutang terbuka</div>}
          {keys.map((k, i) => total[i] > 0 && (
            <div key={k} className={SEGMENT} title={`${ages[k]} · ${jt(total[i])}`} style={{ flexGrow: total[i], flexBasis: 0, backgroundColor: AGE_TONE[k], backgroundImage: SHEEN, color: ink(k) }}>{total[i] / all > 0.08 && share(total[i])}</div>
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-1.5 text-xs">
          {keys.map((k, i) => (
            <li key={k} className="flex items-center gap-1.5 text-muted-foreground"><span className="size-2.5 rounded-full" style={{ backgroundColor: AGE_TONE[k] }} />{ages[k]} <b className="font-semibold text-foreground tabular-nums">{jt(total[i])}</b></li>
          ))}
        </ul>
      </div>

      <div className="grid gap-x-10 gap-y-6 border-t pt-5 lg:grid-cols-2">
        <section className="grid content-start gap-2">
          <h3 className="text-sm font-medium">Per perusahaan</h3>
          <ul className="grid gap-1">
            {companies.map(c => {
              const active = on.includes(c.code)
              const parts = bucketsOf(c.code)
              return (
                <li key={c.code} className={cn('grid grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-3 rounded-lg py-1.5 transition-opacity', !active && 'opacity-45')}>
                  <button type="button" aria-pressed={active} aria-label={`${active ? 'Keluarkan' : 'Masukkan'} ${c.name}`} onClick={() => setOn(active ? on.filter(x => x !== c.code) : [...on, c.code])}
                    className="mt-0.5 grid size-5 place-items-center rounded-full transition-colors" style={active ? { backgroundColor: shade(c.code)[0], color: shade(c.code)[1] } : { boxShadow: 'inset 0 0 0 1.5px var(--border)' }}>
                    {active && <Check className="size-3" strokeWidth={3} />}
                  </button>
                  <span className="grid gap-1.5">
                    <span className="flex items-baseline justify-between gap-3"><Link href={companyHref(c.code)} className="text-sm font-medium hover:underline">{c.name}</Link><span className="font-semibold tabular-nums">{jt(c.receivable)}</span></span>
                    <span className="h-2.5" aria-label={`${c.name}: ${keys.map((k, i) => `${ages[k]} ${jt(parts[i])}`).join(', ')}`}>
                      <span className="flex h-full gap-px overflow-hidden rounded-full" style={{ width: `${Math.max(2, (c.receivable / biggest) * 100)}%` }}>
                        {keys.map((k, i) => parts[i] > 0 && <span key={k} title={`${ages[k]} · ${jt(parts[i])}`} style={{ flexGrow: parts[i], flexBasis: 0, backgroundColor: AGE_TONE[k] }} />)}
                      </span>
                    </span>
                    <span className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                      <span>{c.receivable === 0 ? 'tidak ada piutang' : c.overdue > 0 ? <><b className="font-semibold text-red-600">{jt(c.overdue)} lewat</b> · {pct(c.overdue / c.receivable, 0, false)}</> : 'belum ada yang lewat'}</span>
                      <span>{c.potong > 0 ? `potong ${jt(c.potong)}` : ''}</span>
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
        <OverdueList bare items={overdue.filter(o => on.includes(o.company))} href={contactHref} />
      </div>
    </div>
  )
}

/** How late, in the same steps as the aging buckets: up to 30 days amber, to 60 orange, beyond red. */
const LATE = (days: number) => (days > 60 ? 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300' : days > 30 ? 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300')

/**
 * The accounts that owe most past their due date (user, 2026-11-27: a plainer list looked unfinished): the name with its code apart,
 * the amount, a bar of its share of the biggest, and how late in the aging colours. A row opens that account's Piutang.
 */
export function OverdueList({ items, href, bare }: { items: { company: string; contact: string; ic: boolean; docs: number; late: number; open: number }[]; href: (contact: string) => string; bare?: boolean }) {
  const rows = items.slice(0, 5)
  const most = Math.max(1, ...rows.map(r => r.open))
  return (
    <section className={cn('grid content-start gap-1', !bare && 'border-t pt-4')}>
      <h3 className="mb-1 text-sm font-medium">Lewat jatuh tempo terbesar</h3>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">Tidak ada piutang lewat jatuh tempo.</p> : (
        <ul className="grid gap-0.5">{rows.map(r => {
          const [, code, name] = r.contact.match(/^\[(.+?)\]\s*(.*)$/) ?? [null, null, r.contact]
          return (
            <li key={`${r.company}|${r.contact}`}>
              <Link href={href(r.contact)} className="-mx-2 flex items-start gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted/60">
                <span className="mt-0.5"><Co code={r.company} /></span>
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-medium">{name}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{jt(r.open)}</span>
                  </span>
                  <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="truncate">{code && <span className="font-mono">{code}</span>}{code && ' · '}{r.docs} dokumen{r.ic && ' · antarperusahaan'}</span>
                    <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium', LATE(r.late))}>telat {r.late} hari</span>
                  </span>
                  <span className="h-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-red-400/80" style={{ width: `${(r.open / most) * 100}%` }} /></span>
                </span>
              </Link>
            </li>
          )
        })}</ul>
      )}
    </section>
  )
}
