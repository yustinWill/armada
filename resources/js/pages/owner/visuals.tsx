// The charts of Ringkasan (not a page). Colours: one per company as its badge; jalan / bengkel / nganggur as Status Truk.
import { Link, router } from '@inertiajs/react'
import { ArrowRight, Check, Wrench } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Co } from './parts'

export type CompanyFigure = { code: string; name: string; sales: number; margin: number }
export type FleetRow = { truck_id: number; truck: string; partner: string | null; trips: number; profit: number; income: number; days: DayCount }
export type DayCount = { trip: number; workshop: number; idle: number }
export type FleetDay = DayCount & { date: string; label: string; rit: number }
/** What one date holds: its finished trips, and the trucks with a Bengkel job open (`ran` = it also made a trip that day). */
export type DayDetail = {
  trips?: { id: number; number: string; truck_id: number; truck: string | null; driver_id: number | null; driver: string | null; route: string | null; tonnes: number }[]
  workshop?: { truck_id: number; truck: string | null; job: string; since: string | null; ran: boolean }[]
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

/**
 * The trucks that matter (user, 2026-11-26): the five that earned most and the five that lost most (or earned least), side by side.
 * Each list's header adds its five up, so you see how much of the result sits in a few trucks; each row is a bar from the left, as
 * long as its laba against the biggest of the ten, with the laba at its tip and the margin as a pill. A row opens the truck; all
 * of them are on Kinerja Truk. `rows` come biggest laba first.
 */
export function TruckHighlights({ rows, query }: { rows: FleetRow[]; query: Record<string, string | number> }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Belum ada truk di periode ini.</p>
  const best = rows.slice(0, 5)
  const worst = rows.slice(5).slice(-5).reverse() // never a truck twice
  const most = Math.max(1, ...[...best, ...worst].map(r => Math.abs(r.profit)))
  const side = (title: string, items: FleetRow[]) => {
    const sum = items.reduce((n, r) => n + r.profit, 0)
    return (
      <section className="grid content-start gap-2">
        <header className="flex items-baseline justify-between gap-3">
          <h3 className="flex items-center gap-2 text-sm font-medium"><span className={cn('size-2.5 rounded-full', sum < 0 ? 'bg-red-500' : 'bg-emerald-600')} />{title}</h3>
          <span className={cn('text-sm font-semibold tabular-nums', sum < 0 ? 'text-red-600' : 'text-emerald-700')}>{jt(sum)}</span>
        </header>
        <ul className="grid gap-1">
          {items.map(r => (
            <li key={r.truck_id}>
              <Link href={route('hauling.trucks.show', { company: 'HL', truck: r.truck_id, ...query })} className="-mx-2 grid grid-cols-[4.75rem_minmax(0,1fr)_3.5rem] items-center gap-3 rounded-lg px-2 py-1 hover:bg-muted/60">
                <span className="min-w-0" title={r.partner ?? 'Milik sendiri'}>
                  <span className="block truncate text-sm font-medium">{r.truck}</span>
                  <span className="block text-[11px] leading-tight text-muted-foreground">{r.trips} rit</span>
                </span>
                <span className="flex h-7 items-center gap-2 rounded-md bg-muted/40">
                  <span className={cn('h-full rounded-md', r.profit < 0 ? 'bg-red-500' : 'bg-emerald-600')} style={{ width: `${Math.max(1.5, (Math.abs(r.profit) / most) * 70)}%`, backgroundImage: SHEEN }} />
                  <span className={cn('text-xs font-semibold whitespace-nowrap tabular-nums', r.profit < 0 && 'text-red-600')}>{jt(r.profit)}</span>
                </span>
                <span className={cn('rounded-full px-2 py-0.5 text-center text-xs tabular-nums', !r.income ? 'text-muted-foreground' : r.profit < 0 ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300')}>{r.income ? pct(r.profit / r.income, 0, false) : '–'}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    )
  }
  return (
    <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
      {side('5 terbaik', best)}
      {worst.length > 0 && side('5 terburuk', worst)}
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
function DayDialog({ day, detail, fleet, title, onClose }: { day: FleetDay; detail: DayDetail; fleet: number; title: string; onClose: () => void }) {
  const trips = detail.trips ?? [], shop = detail.workshop ?? []
  const th = 'px-2 py-1.5 text-left text-xs font-medium text-muted-foreground'
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{day.trip} dari {day.trip + day.workshop + day.idle || fleet} truk jalan · {num(day.rit)} rit{shop.length > 0 && ` · ${shop.length} truk di bengkel`}</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[65vh] gap-5 overflow-auto">
          <section>
            <h3 className="mb-1.5 text-sm font-semibold">Di bengkel ({shop.length})</h3>
            {shop.length === 0 ? <p className="text-sm text-muted-foreground">Tidak ada truk di bengkel hari ini.</p> : (
              <ul className="grid gap-1.5">{shop.map(w => (
                <li key={w.truck_id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
                  <span><Link href={route('hauling.trucks.show', { company: 'HL', truck: w.truck_id })} className="font-medium hover:underline">{w.truck}</Link><span className="text-muted-foreground"> · {w.job}{w.since && ` · sejak ${w.since.slice(8)}/${w.since.slice(5, 7)}`}</span></span>
                  {w.ran && <span className="text-xs text-muted-foreground">tetap jalan hari ini</span>}
                </li>
              ))}</ul>
            )}
          </section>
          <section>
            <h3 className="mb-1.5 text-sm font-semibold">Ritase ({trips.length})</h3>
            {trips.length === 0 ? <p className="rounded-lg bg-muted/50 px-3 py-4 text-sm text-muted-foreground">Tidak ada truk yang jalan hari ini.</p> : (
              <div className="overflow-hidden rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50"><tr><th className={th}>Surat tugas</th><th className={th}>Truk</th><th className={th}>Sopir</th><th className={th}>Rute</th><th className={cn(th, 'text-right')}>Ton</th></tr></thead>
                  <tbody>{trips.map(t => (
                    <tr key={t.id} className="border-t">
                      <td className="px-2 py-1.5"><Link href={route('hauling.trips.show', { company: 'HL', trip: t.id })} className="font-mono text-xs text-primary hover:underline">{t.number}</Link></td>
                      <td className="px-2 py-1.5 font-medium"><Link href={route('hauling.trucks.show', { company: 'HL', truck: t.truck_id })} className="hover:underline">{t.truck}</Link></td>
                      <td className="px-2 py-1.5">{t.driver_id ? <Link href={route('hauling.drivers.show', { company: 'HL', contact: t.driver_id })} className="hover:underline">{t.driver}</Link> : '–'}</td>
                      <td className="px-2 py-1.5 text-muted-foreground">{t.route ?? '–'}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{num(t.tonnes, 1)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>
        </div>
        <DialogFooter className="sm:justify-between">
          <span className="self-center text-xs text-muted-foreground">{day.idle > 0 && `${day.idle} truk nganggur`}</span>
          <Button variant="outline" render={<Link href={route('hauling.trips.index', { company: 'HL', tab: 'done', view: 'range', from: day.date, to: day.date })} />}>Semua surat tugas hari ini <ArrowRight /></Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const AGE_TONE: Record<string, string> = { current: '#94a3b8', d30: '#fbbf24', d60: '#f97316', d90: '#ef4444', older: '#991b1b' }

const SEGMENT = 'flex min-w-1.5 items-center justify-center overflow-hidden rounded-md px-1 text-[11px] font-semibold whitespace-nowrap'

/**
 * What customers owe today (user, 2026-11-26: the same look as the other dashboards): the total with what is late, one bar split by
 * how late, each part with its rupiah and share. Per company it is the table at the bottom of the page.
 */
export function Aging({ rows, ages }: { rows: AgingRow[]; ages: Record<string, string> }) {
  const keys = Object.keys(ages)
  const bucket = (a: string) => rows.reduce((n, r) => n + Number(r[a]), 0)
  const owed = (r: AgingRow) => keys.reduce((n, a) => n + Number(r[a]), 0)
  const total = keys.reduce((n, a) => n + bucket(a), 0)
  const late = total - bucket('current')
  const share = (v: number) => (total ? pct(v / total, 0, false) : '–')
  const line = (key: string, dot: string, name: ReactNode, value: string, part: string, to?: string) => {
    const body = <><span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: dot }} /><span className="min-w-0 flex-1 truncate">{name}</span>
      <span className="font-semibold tabular-nums">{value}</span><span className="w-10 text-right text-xs text-muted-foreground tabular-nums">{part}</span></>
    return <li key={key}>{to ? <Link href={to} className="-mx-2 flex items-center gap-2 rounded-md px-2 py-0.5 text-sm hover:bg-muted/60">{body}</Link> : <div className="flex items-center gap-2 py-0.5 text-sm">{body}</div>}</li>
  }
  return (
    <div className="grid gap-4">
      <div>
        <div className="text-xs text-muted-foreground">Piutang terbuka · hari ini</div>
        <div className="text-3xl font-semibold tracking-tight tabular-nums">{jt(total)}</div>
        <div className={cn('text-xs', late ? 'text-red-600' : 'text-muted-foreground')}>{late ? `${jt(late)} lewat jatuh tempo (${share(late)})` : 'belum ada yang lewat jatuh tempo'}</div>
      </div>

      <section className="grid gap-2">
        <h3 className="text-sm font-medium">Menurut keterlambatan</h3>
        <div className="flex h-8 gap-0.5">
          {total === 0 && <div className="flex flex-1 items-center rounded-md bg-muted/60 px-3 text-xs text-muted-foreground">tidak ada piutang terbuka</div>}
          {keys.filter(a => bucket(a) > 0).map(a => (
            <div key={a} className={SEGMENT} style={{ flexGrow: bucket(a), flexBasis: 0, backgroundColor: AGE_TONE[a], backgroundImage: SHEEN, color: a === 'current' || a === 'd30' ? '#1e293b' : '#fff' }}>{bucket(a) / total > 0.12 && share(bucket(a))}</div>
          ))}
        </div>
        <ul>{keys.map(a => line(a, AGE_TONE[a], ages[a], jt(bucket(a)), share(bucket(a))))}</ul>
      </section>

    </div>
  )
}

/**
 * Per company, what is owed today (user, 2026-11-26): the open amount, a bar of how much of it is late (red) and how much is not yet
 * due, and the potong still to be taken; a block opens that company's own receivables page. The total closes the list.
 */
export function CompanyReceivables({ rows, href }: { rows: { code: string; name: string; receivable: number; overdue: number; potong: number }[]; href: (code: string) => string }) {
  const block = (name: string, c: { receivable: number; overdue: number; potong: number }, to?: string) => {
    const body = (
      <>
        <span className="flex items-baseline justify-between gap-3"><span className={cn('text-sm', to ? 'font-medium' : 'font-semibold')}>{name}</span><span className="text-base font-semibold tabular-nums">{jt(c.receivable)}</span></span>
        <span className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted">
          {c.overdue > 0 && <span className="rounded-full bg-red-400" style={{ flexGrow: c.overdue, flexBasis: 0 }} />}
          {c.receivable - c.overdue > 0 && <span className="rounded-full bg-slate-300" style={{ flexGrow: c.receivable - c.overdue, flexBasis: 0 }} />}
        </span>
        <span className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>{c.receivable === 0 ? 'tidak ada piutang' : c.overdue > 0 ? <><b className="font-semibold text-red-600">{jt(c.overdue)} lewat</b> · {pct(c.overdue / c.receivable, 0, false)}</> : 'belum ada yang lewat'}</span>
          <span>{c.potong > 0 ? `potong ${jt(c.potong)}` : ''}</span>
        </span>
      </>
    )
    return to ? <Link key={name} href={to} className="-mx-2 grid gap-1.5 rounded-lg px-2 py-2 hover:bg-muted/60">{body}</Link> : <div key={name} className="grid gap-1.5 border-t pt-3">{body}</div>
  }
  const sum = (k: 'receivable' | 'overdue' | 'potong') => rows.reduce((n, r) => n + r[k], 0)
  return (
    <div className="flex h-full flex-col justify-between gap-2">
      {rows.map(r => block(r.name, r, href(r.code)))}
      {block('Total', { receivable: sum('receivable'), overdue: sum('overdue'), potong: sum('potong') })}
    </div>
  )
}

/** The accounts that owe most past their due date: who, how many documents, how late. */
export function OverdueList({ items, href, bare }: { items: { company: string; contact: string; ic: boolean; docs: number; late: number; open: number }[]; href: (contact: string) => string; bare?: boolean }) {
  return (
    <section className={cn('grid content-start gap-1', !bare && 'border-t pt-4')}>
      <h3 className="mb-1 text-sm font-medium">Lewat jatuh tempo terbesar</h3>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">Tidak ada piutang lewat jatuh tempo.</p> : (
        <ul>{items.slice(0, 5).map(r => (
          <li key={`${r.company}|${r.contact}`}>
            <Link href={href(r.contact)} className="-mx-2 flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60">
              <Co code={r.company} />
              <span className="min-w-0 flex-1"><span className="block truncate">{r.contact}</span><span className="block truncate text-xs text-muted-foreground">{r.ic && 'antarperusahaan · '}{r.docs} dokumen · sampai {r.late} hari</span></span>
              <span className="font-semibold tabular-nums">{jt(r.open)}</span>
            </Link>
          </li>
        ))}</ul>
      )}
    </section>
  )
}
