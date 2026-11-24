import { Link } from '@inertiajs/react'
import { Ban, Flag, Fuel, Hourglass, type LucideIcon, LogIn, LogOut, Receipt, Truck as TruckIcon } from 'lucide-react'
import { cloneElement, type ReactNode, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'

type Step = { key: 'income' | 'wages' | 'fuel' | 'workshop' | 'other' | 'leasing' | 'estimate'; amount: number; fleet: number | null }
type Day = { date: string; label: string; status: 'trip' | 'workshop' | 'idle' | 'future'; trips: number; job: string | null; since: string | null }
type Peer = { truck: string; trips: number; income: number; wages: number; fuel: number; workshop: number; other: number; profit: number }
type Part = { title: string; note: string; amount: number; href: string | null }
/** What the side panel shows: a waterfall step, laba, rit, the days in the workshop, or one day. */
export type Panel = Step['key'] | 'net' | 'trips' | 'days' | `day:${string}`
type Event = { date: string; at: string; kind: keyof typeof EVENT; title: string; note: string; href: string | null; tonnes?: number; income?: number }
export type Story = {
  steps: Step[]; parts: Record<Step['key'], Part[]>; trips: number; medianTrips: number | null; margin: number | null; peers: Peer[]
  causes: { key: Panel; title: string; note: string; impact: number | null; fleet: boolean }[]; profit: number | null; estimate: number
  fleetProfit: number | null; occupancy: number; days: Day[]; events: Event[]
}

const STEP: Record<Step['key'], string> = { income: 'Pendapatan', wages: 'Upah', fuel: 'Solar', workshop: 'Bengkel', other: 'Lain', leasing: 'Leasing', estimate: 'Belum ditagih' }
const EVENT: Record<string, [LucideIcon, string]> = {
  trip: [Flag, 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'],
  jalan: [TruckIcon, 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'],
  batal: [Ban, 'bg-muted text-muted-foreground'],
  masuk: [LogIn, 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300'],
  keluar: [LogOut, 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300'],
  bengkel: [Hourglass, 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300'],
  solar: [Fuel, 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'],
  biaya: [Receipt, 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'],
}
const signed = (v: number) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${jt(Math.abs(v))}`

/** Kenapa untung / rugi, the waterfall, the days and the chronology of one truck in the scope (user, 2026-11-24). */
export function TruckStory({ story: s, panel, onPanel }: { story: Story; panel: Panel | null; onPanel: (p: Panel | null) => void }) {
  if (s.profit === null) return null
  const net = s.profit - s.estimate
  const loss = net < 0
  return (
    <section id="cerita" className="grid scroll-mt-20 gap-4">
      <Card>
        <CardHeader>
          <CardDescription>{loss ? 'Kenapa rugi' : 'Kenapa untung'}</CardDescription>
          <CardTitle className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className={cn('text-3xl', loss ? 'text-red-600' : 'text-emerald-600')}>{signed(net)}</span>
            <span className="text-sm font-normal text-muted-foreground">
              {s.estimate > 0 ? `perkiraan, termasuk bengkel belum ditagih ${jt(s.estimate)} · Laba per Truk ${signed(s.profit)}` : 'laba di Laba per Truk'}
              {' · '}{s.fleetProfit === null ? 'belum cukup truk lain yang jalan untuk dibandingkan' : <Hint tip={<Peers story={s} of="net" />}>{`median truk lain ${signed(s.fleetProfit)}`}</Hint>}
            </span>
          </CardTitle>
        </CardHeader>
        {s.causes.length > 0 && (
          <CardContent className="grid gap-2 sm:grid-cols-3">
            {s.causes.map(c => {
              const card = <button type="button" onClick={() => onPanel(c.key)} className="rounded-lg bg-muted/60 px-3 py-2 text-left transition-colors hover:bg-muted" />
              const body = <>
                <div className="font-medium">{c.title}</div>
                <div className="text-sm text-muted-foreground">{c.note}</div>
                {c.impact !== null && <div className={cn('mt-1 text-xs font-medium tabular-nums', c.impact < 0 ? 'text-red-600' : 'text-emerald-600')}>{signed(c.impact)}{c.fleet && ' dibanding truk lain'}</div>}
              </>
              return c.fleet
                ? <Tooltip key={c.key}><TooltipTrigger render={card}>{body}</TooltipTrigger><TooltipContent className="max-w-xs"><Peers story={s} of={c.key as Compared} /></TooltipContent></Tooltip>
                : cloneElement(card, { key: c.key }, body)
            })}
          </CardContent>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Dari pendapatan ke laba</CardTitle>
            <CardDescription>{s.fleetProfit === null ? 'Belum cukup truk lain yang jalan di rentang ini untuk dibandingkan.' : 'Angka abu = median truk lain untuk rit yang sama. Arahkan untuk melihat truknya.'}</CardDescription>
          </CardHeader>
          <CardContent><Waterfall story={s} net={net} onPick={onPanel} /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Hari per hari</CardTitle>
            <CardDescription>Okupansi {pct(s.occupancy, 0, false)} · {s.days.filter(d => d.status === 'workshop').length} hari di bengkel · {s.days.filter(d => d.status === 'idle').length} hari nganggur</CardDescription>
          </CardHeader>
          <CardContent><Days days={s.days} onPick={onPanel} /></CardContent>
        </Card>
      </div>

      <Chronology events={s.events} />
      <StoryPanel story={s} net={net} panel={panel} onPanel={onPanel} />
    </section>
  )
}

/** Income, then each cost starting where the last ended, the profit last; an open job's estimate hatched. One scale. */
function Waterfall({ story: s, net, onPick }: { story: Story; net: number; onPick: (p: Panel) => void }) {
  let run = 0
  const bars = s.steps.map(st => {
    const from = run
    run = st.key === 'income' ? st.amount : run - st.amount
    return { key: st.key as Step['key'] | 'net', label: STEP[st.key], from, to: run, amount: st.amount, fleet: st.fleet }
  })
  bars.push({ key: 'net', label: 'Laba', from: 0, to: net, amount: net, fleet: null })
  const all = [0, ...bars.flatMap(b => [b.from, b.to])]
  const lo = Math.min(...all), span = Math.max(...all) - lo || 1
  const at = (v: number) => ((v - lo) / span) * 100
  return (
    <ol className="grid gap-0.5">
      {bars.map(b => {
        const total = b.key === 'income' || b.key === 'net'
        const tone = b.key === 'income' ? 'bg-sky-600' : b.key === 'net' ? (net < 0 ? 'bg-red-500' : 'bg-emerald-500') : 'bg-orange-500'
        const row = <button type="button" onClick={() => onPick(b.key)}
          className={cn('-mx-2 grid w-[calc(100%+1rem)] grid-cols-[6rem_minmax(0,1fr)_6.5rem] items-center gap-3 rounded-md px-2 py-1 text-left text-sm transition-colors hover:bg-muted', b.key === 'net' && 'font-semibold')} />
        const body = <>
          <span>{b.label}</span>
          <span className="relative h-5">
            <span className="absolute inset-y-0 w-px bg-border" style={{ left: `${at(0)}%` }} />
            <span className={cn('absolute inset-y-0 min-w-0.5 rounded-sm', tone)}
              style={{ left: `${at(Math.min(b.from, b.to))}%`, width: `${Math.abs(at(b.to) - at(b.from))}%`,
                ...(b.key === 'estimate' && { backgroundImage: 'repeating-linear-gradient(45deg, transparent 0 4px, rgb(255 255 255 / 0.55) 4px 8px)' }) }} />
          </span>
          <span className="text-right tabular-nums">{total ? signed(b.amount) : b.amount ? `−${jt(b.amount)}` : jt(0)}
            {b.fleet !== null && <span className="block text-xs font-normal text-muted-foreground">{jt(b.fleet)}</span>}
          </span>
        </>
        return (
          <li key={b.key} className={cn(b.key === 'net' && 'border-t pt-1')}>
            {b.fleet !== null
              ? <Tooltip><TooltipTrigger render={row}>{body}</TooltipTrigger><TooltipContent className="max-w-xs"><Peers story={s} of={b.key as Compared} /></TooltipContent></Tooltip>
              : cloneElement(row, {}, body)}
          </li>
        )
      })}
    </ol>
  )
}

/** The driver page's calendar, coloured by what the truck did each day. */
function Days({ days, onPick }: { days: Day[]; onPick: (p: Panel) => void }) {
  if (days.length === 0) return <p className="text-sm text-muted-foreground">Pilih periode.</p>
  const lead = (new Date(`${days[0].date}T00:00:00`).getDay() + 6) % 7
  const most = Math.max(1, ...days.map(d => d.trips))
  return (
    <>
      <div className="mx-auto grid max-w-md grid-cols-7 gap-1.5">
        {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(w => <div key={w} className="text-center text-[11px] text-muted-foreground">{w}</div>)}
        {Array.from({ length: lead }, (_, i) => <div key={`lead-${i}`} />)}
        {days.map(d => (
          <button type="button" key={d.date} disabled={d.status === 'future'} onClick={() => onPick(`day:${d.date}`)} title={`${d.label}: ${d.status === 'trip' ? `${d.trips} rit` : d.status === 'workshop' ? `bengkel ${d.job}` : d.status === 'idle' ? 'nganggur' : 'belum lewat'}`}
            className={cn('flex aspect-square flex-col items-center justify-center rounded-md border text-xs enabled:cursor-pointer enabled:hover:ring-2 enabled:hover:ring-ring/50',
              d.status === 'trip' && 'border-sky-300 dark:border-sky-700',
              d.status === 'workshop' && 'border-orange-300 bg-orange-500 text-white dark:border-orange-700',
              d.status === 'idle' && 'bg-muted/60 text-muted-foreground',
              d.status === 'future' && 'border-dashed text-muted-foreground')}
            style={d.status === 'trip' ? { backgroundColor: `color-mix(in oklch, var(--color-sky-500) ${25 + 55 * (d.trips / most)}%, transparent)` } : undefined}>
            <span className="text-[10px] leading-none">{Number(d.date.slice(8))}</span>
            <span className="mt-0.5 font-semibold tabular-nums">{d.status === 'trip' ? d.trips : d.status === 'workshop' ? 'B' : '·'}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-sky-500" /> Jalan (angka = rit)</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-orange-500" /> Bengkel</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm border bg-muted" /> Nganggur</span>
      </div>
    </>
  )
}

/** A day's finished trips as one line that opens; everything else as it is. */
type Row = { event: Event; trips: Event[] }
const byDay = (events: Event[]) => events.reduce<Row[]>((rows, e) => {
  const last = rows.at(-1)
  if (e.kind === 'trip' && last?.event.kind === 'trip' && last.event.date === e.date) last.trips.push(e)
  else rows.push({ event: e, trips: [e] })
  return rows
}, [])

/** Oldest first; a long scope shows its latest 30 lines until asked. */
function Chronology({ events }: { events: Event[] }) {
  const [all, setAll] = useState(false)
  const rows = byDay(events)
  const name = (e: Event) => (e.href ? <Link href={e.href} className="hover:underline">{e.title}</Link> : e.title)
  const sum = (trips: Event[], k: 'tonnes' | 'income') => trips.reduce((n, t) => n + (t[k] ?? 0), 0)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Kronologi</CardTitle>
        <CardDescription>Ritase, keluar-masuk bengkel, klaim solar dan biaya, urut tanggal. Ritase sehari digabung; klik untuk rinciannya.</CardDescription>
        {rows.length > 30 && <CardAction><Button variant="ghost" size="sm" onClick={() => setAll(!all)}>{all ? '30 terakhir' : `Semua ${rows.length}`}</Button></CardAction>}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">Tidak ada kejadian di rentang ini.</p> : (
          <ol className="relative grid before:absolute before:top-2 before:bottom-2 before:left-[5.75rem] before:w-px before:bg-border">
            {(all ? rows : rows.slice(-30)).map(({ event: e, trips }, i) => {
              const [Icon, tone] = EVENT[e.kind]
              return (
                <li key={`${e.date}-${i}`} className="grid grid-cols-[4.5rem_1.5rem_minmax(0,1fr)] items-start gap-2 py-1.5">
                  <span className="pt-0.5 text-right text-xs text-muted-foreground tabular-nums">{e.at}</span>
                  <span className={cn('relative z-10 flex size-6 items-center justify-center rounded-full', tone)}><Icon className="size-3.5" /></span>
                  {trips.length > 1 ? (
                    <details className="min-w-0 text-sm">
                      <summary className="cursor-pointer font-medium">{trips.length} rit <span className="font-normal text-muted-foreground">· {num(sum(trips, 'tonnes'), 1)} t · pendapatan {jt(sum(trips, 'income'))}</span></summary>
                      <ul className="mt-1 grid gap-1">{trips.map(t => <li key={t.title}><span className="font-medium">{name(t)}</span><span className="block text-muted-foreground">{t.note}</span></li>)}</ul>
                    </details>
                  ) : <span className="min-w-0 text-sm"><span className="font-medium">{name(e)}</span><span className="block text-muted-foreground">{e.note}</span></span>}
                </li>
              )
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)

/** The records behind what was clicked, summing to its figure; the page stays where it is. */
function StoryPanel({ story: s, net, panel, onPanel }: { story: Story; net: number; panel: Panel | null; onPanel: (p: Panel | null) => void }) {
  const day = panel?.startsWith('day:') ? s.days.find(d => `day:${d.date}` === panel) : undefined
  const step = s.steps.find(st => st.key === panel)
  const count = (status: Day['status']) => s.days.filter(d => d.status === status).length
  const title = day ? day.label : panel === 'net' ? 'Laba' : panel === 'trips' ? `${s.trips} rit` : panel === 'days' ? 'Servis' : panel ? STEP[panel as Step['key']] : ''
  return (
    <Sheet open={panel !== null} onOpenChange={o => !o && onPanel(null)}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>
            {day ? (day.status === 'trip' ? `${day.trips} rit selesai` : day.status === 'workshop' ? 'Di bengkel' : 'Tidak jalan')
              : panel === 'net' ? 'Pendapatan dikurangi setiap biaya; klik satu baris untuk rinciannya.'
              : panel === 'trips' || panel === 'days' ? `${count('trip')} hari jalan · ${count('workshop')} hari di bengkel · ${count('idle')} hari nganggur`
              : step && `${s.parts[step.key].length} catatan, jumlahnya sama dengan batangnya`}
          </SheetDescription>
        </SheetHeader>
        <div className="grid gap-4 px-4 pb-6 text-sm">
          {step && <>
            <Parts rows={s.parts[step.key]} total={step.amount} />
            {step.fleet !== null && (
              <div className="rounded-lg border p-2.5"><Peers story={s} of={step.key as Compared} /><p className="mt-2 border-t pt-2">Selisih truk ini <b className="tabular-nums">{signed(step.amount - step.fleet)}</b></p></div>
            )}
            {step.key === 'estimate' && <p className="text-muted-foreground">Baru menjadi biaya Hauling saat truk keluar bengkel, jadi belum ada di Laba per Truk.</p>}
          </>}
          {panel === 'net' && (
            <ul className="divide-y rounded-lg border">
              {s.steps.map(st => (
                <li key={st.key}><button type="button" onClick={() => onPanel(st.key)} className="flex w-full justify-between gap-3 px-3 py-2 text-left hover:bg-muted">
                  <span>{STEP[st.key]}</span><span className="tabular-nums">{st.key === 'income' || !st.amount ? rp(st.amount) : `−${rp(st.amount)}`}</span>
                </button></li>
              ))}
              <li className="flex justify-between gap-3 bg-muted/40 px-3 py-2 font-medium"><span>Laba{s.estimate > 0 && ' (perkiraan)'}</span><span className="tabular-nums">{rp(net)}</span></li>
            </ul>
          )}
          {panel === 'trips' && <>
            {s.medianTrips !== null && s.margin !== null && (
              <p className="rounded-lg border p-2.5">({s.trips} − median truk lain {num(s.medianTrips, 1)} rit) × {rp(s.margin)} = <b className="tabular-nums">{signed((s.trips - s.medianTrips) * s.margin)}</b>
                <span className="block text-xs text-muted-foreground">{rp(s.margin)} = median pendapatan per rit dikurangi median tiap biaya per rit, tanpa leasing, dari truk lain yang jalan.</span></p>
            )}
            <Parts rows={s.parts.income} total={s.parts.income.reduce((n, r) => n + r.amount, 0)} />
          </>}
          {panel === 'days' && <>
            <Events events={s.events.filter(e => ['masuk', 'keluar', 'bengkel'].includes(e.kind))} />
            {s.parts.workshop.length > 0 && <><h3 className="font-semibold">Tagihan bengkel di rentang ini</h3><Parts rows={s.parts.workshop} total={s.parts.workshop.reduce((n, r) => n + r.amount, 0)} /></>}
          </>}
          {day && <>
            {day.job && day.since && <p className="rounded-lg border p-2.5">{day.job} · hari ke-{daysBetween(day.since, day.date) + 1} di bengkel</p>}
            <Events events={s.events.filter(e => e.date === day.date)} />
          </>}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Parts({ rows, total }: { rows: Part[]; total: number }) {
  if (rows.length === 0) return <p className="text-muted-foreground">Tidak ada catatan di rentang ini.</p>
  return (
    <ul className="divide-y rounded-lg border">
      {rows.map((r, i) => (
        <li key={`${r.title}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-3 py-2">
          <span className="font-medium">{r.href ? <Link href={r.href} className="text-primary hover:underline">{r.title}</Link> : r.title}</span>
          <span className="row-span-2 self-center font-medium tabular-nums">{rp(r.amount)}</span>
          <span className="text-xs text-muted-foreground">{r.note}</span>
        </li>
      ))}
      <li className="flex justify-between gap-3 bg-muted/40 px-3 py-2 font-medium"><span>Jumlah</span><span className="tabular-nums">{rp(total)}</span></li>
    </ul>
  )
}

function Events({ events }: { events: Event[] }) {
  if (events.length === 0) return <p className="text-muted-foreground">Tidak ada kejadian tercatat.</p>
  return (
    <ul className="divide-y rounded-lg border">
      {events.map((e, i) => (
        <li key={`${e.title}-${i}`} className="px-3 py-2">
          <span className="font-medium">{e.href ? <Link href={e.href} className="text-primary hover:underline">{e.title}</Link> : e.title}</span>
          <span className="block text-xs text-muted-foreground">{e.at} · {e.note}</span>
        </li>
      ))}
    </ul>
  )
}

type Compared = 'income' | 'wages' | 'fuel' | 'workshop' | 'other' | 'trips' | 'net'
const median = (v: number[]) => { const a = [...v].sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2 }

/** The other trucks behind a comparison: each one's figure (per rit for money), their median, and what it is for this truck's rit. */
function Peers({ story: s, of }: { story: Story; of: Compared }) {
  const perRit = of !== 'trips' && of !== 'net'
  const value = (p: Peer) => (of === 'trips' ? p.trips : of === 'net' ? p.profit : p[of] / p.trips)
  const show = (v: number) => (of === 'trips' ? `${num(v, 1)} rit` : rp(v))
  const rows = s.peers.map(p => ({ ...p, value: value(p) })).sort((a, b) => b.value - a.value)
  const mid = median(rows.map(r => r.value))
  return (
    <div className="grid w-full gap-1.5 text-left text-xs">
      <p>Truk lain = {s.peers.length} truk lain yang jalan di rentang ini, milik sendiri dan mitra.</p>
      <ul className="grid gap-0.5">
        {rows.map(r => <li key={r.truck} className="flex justify-between gap-4"><span>{r.truck}{of !== 'trips' && <span className="opacity-60"> · {r.trips} rit</span>}</span><span className="tabular-nums">{show(r.value)}{perRit && '/rit'}</span></li>)}
      </ul>
      <p className="flex justify-between gap-4 border-t border-current/20 pt-1.5 font-semibold"><span>Median</span><span className="tabular-nums">{show(mid)}{perRit && '/rit'}</span></p>
      {perRit && <p className="flex justify-between gap-4"><span>× {s.trips} rit truk ini</span><span className="tabular-nums">{rp(mid * s.trips)}</span></p>}
    </div>
  )
}

const Hint = ({ tip, children }: { tip: ReactNode; children: ReactNode }) => (
  <Tooltip><TooltipTrigger render={<button type="button" className="cursor-help underline decoration-dotted underline-offset-4" />}>{children}</TooltipTrigger><TooltipContent className="max-w-xs">{tip}</TooltipContent></Tooltip>
)
