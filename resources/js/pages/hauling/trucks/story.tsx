import { Link } from '@inertiajs/react'
import { Ban, Flag, Fuel, Hourglass, type LucideIcon, LogIn, LogOut, Receipt, Truck as TruckIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'

type Step = { key: 'income' | 'wages' | 'fuel' | 'workshop' | 'other' | 'leasing' | 'estimate'; amount: number; fleet: number | null }
type Day = { date: string; label: string; status: 'trip' | 'workshop' | 'idle' | 'future'; trips: number; job: string | null }
type Event = { date: string; at: string; kind: keyof typeof EVENT; title: string; note: string; href: string | null; tonnes?: number; income?: number }
export type Story = {
  steps: Step[]; causes: { title: string; note: string; impact: number | null; fleet: boolean }[]; profit: number | null; estimate: number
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
export function TruckStory({ story: s }: { story: Story }) {
  if (s.profit === null) return null
  const net = s.profit - s.estimate
  const loss = net < 0
  return (
    <section className="grid gap-4">
      <Card>
        <CardHeader>
          <CardDescription>{loss ? 'Kenapa rugi' : 'Kenapa untung'}</CardDescription>
          <CardTitle className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className={cn('text-3xl', loss ? 'text-red-600' : 'text-emerald-600')}>{signed(net)}</span>
            <span className="text-sm font-normal text-muted-foreground">
              {s.estimate > 0 ? `perkiraan, termasuk bengkel belum ditagih ${jt(s.estimate)} · Laba per Truk ${signed(s.profit)}` : 'laba di Laba per Truk'}
              {' · '}{s.fleetProfit === null ? 'belum cukup truk jalan untuk dibandingkan' : `median armada ${signed(s.fleetProfit)}`}
            </span>
          </CardTitle>
        </CardHeader>
        {s.causes.length > 0 && (
          <CardContent className="grid gap-2 sm:grid-cols-3">
            {s.causes.map(c => (
              <div key={c.title} className="rounded-lg bg-muted/60 px-3 py-2">
                <div className="font-medium">{c.title}</div>
                <div className="text-sm text-muted-foreground">{c.note}</div>
                {c.impact !== null && <div className={cn('mt-1 text-xs font-medium tabular-nums', c.impact < 0 ? 'text-red-600' : 'text-emerald-600')}>{signed(c.impact)}{c.fleet && ' dibanding armada'}</div>}
              </div>
            ))}
          </CardContent>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Dari pendapatan ke laba</CardTitle>
            <CardDescription>{s.fleetProfit === null ? 'Belum cukup truk jalan di rentang ini untuk dibandingkan.' : 'Angka abu = median armada untuk rit yang sama.'}</CardDescription>
          </CardHeader>
          <CardContent><Waterfall steps={s.steps} net={net} /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Hari per hari</CardTitle>
            <CardDescription>Okupansi {pct(s.occupancy, 0, false)} · {s.days.filter(d => d.status === 'workshop').length} hari di bengkel · {s.days.filter(d => d.status === 'idle').length} hari nganggur</CardDescription>
          </CardHeader>
          <CardContent><Days days={s.days} /></CardContent>
        </Card>
      </div>

      <Chronology events={s.events} />
    </section>
  )
}

/** Income, then each cost starting where the last ended, the profit last; an open job's estimate hatched. One scale. */
function Waterfall({ steps, net }: { steps: Step[]; net: number }) {
  let run = 0
  const bars = steps.map(st => {
    const from = run
    run = st.key === 'income' ? st.amount : run - st.amount
    return { key: st.key as string, label: STEP[st.key], from, to: run, amount: st.amount, fleet: st.fleet }
  })
  bars.push({ key: 'net', label: 'Laba', from: 0, to: net, amount: net, fleet: null })
  const all = [0, ...bars.flatMap(b => [b.from, b.to])]
  const lo = Math.min(...all), span = Math.max(...all) - lo || 1
  const at = (v: number) => ((v - lo) / span) * 100
  return (
    <ol className="grid gap-2">
      {bars.map(b => {
        const total = b.key === 'income' || b.key === 'net'
        const tone = b.key === 'income' ? 'bg-sky-600' : b.key === 'net' ? (net < 0 ? 'bg-red-500' : 'bg-emerald-500') : 'bg-orange-500'
        return (
          <li key={b.key} title={`${b.label}: ${rp(b.amount)}${b.fleet !== null ? ` · armada ${rp(b.fleet)}` : ''}`}
            className={cn('grid grid-cols-[6rem_minmax(0,1fr)_6.5rem] items-center gap-3 text-sm', b.key === 'net' && 'border-t pt-2 font-semibold')}>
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
          </li>
        )
      })}
    </ol>
  )
}

/** The driver page's calendar, coloured by what the truck did each day. */
function Days({ days }: { days: Day[] }) {
  if (days.length === 0) return <p className="text-sm text-muted-foreground">Pilih periode.</p>
  const lead = (new Date(`${days[0].date}T00:00:00`).getDay() + 6) % 7
  const most = Math.max(1, ...days.map(d => d.trips))
  return (
    <>
      <div className="mx-auto grid max-w-md grid-cols-7 gap-1.5">
        {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(w => <div key={w} className="text-center text-[11px] text-muted-foreground">{w}</div>)}
        {Array.from({ length: lead }, (_, i) => <div key={`lead-${i}`} />)}
        {days.map(d => (
          <div key={d.date} title={`${d.label}: ${d.status === 'trip' ? `${d.trips} rit` : d.status === 'workshop' ? `bengkel ${d.job}` : d.status === 'idle' ? 'nganggur' : 'belum lewat'}`}
            className={cn('flex aspect-square flex-col items-center justify-center rounded-md border text-xs',
              d.status === 'trip' && 'border-sky-300 dark:border-sky-700',
              d.status === 'workshop' && 'border-orange-300 bg-orange-500 text-white dark:border-orange-700',
              d.status === 'idle' && 'bg-muted/60 text-muted-foreground',
              d.status === 'future' && 'border-dashed text-muted-foreground')}
            style={d.status === 'trip' ? { backgroundColor: `color-mix(in oklch, var(--color-sky-500) ${25 + 55 * (d.trips / most)}%, transparent)` } : undefined}>
            <span className="text-[10px] leading-none">{Number(d.date.slice(8))}</span>
            <span className="mt-0.5 font-semibold tabular-nums">{d.status === 'trip' ? d.trips : d.status === 'workshop' ? 'B' : '·'}</span>
          </div>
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
