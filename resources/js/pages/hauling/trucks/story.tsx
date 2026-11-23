import { Link } from '@inertiajs/react'
import { Ban, Flag, Fuel, Hourglass, type LucideIcon, LogIn, LogOut, Receipt, Truck as TruckIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { jt, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'

type Step = { key: 'income' | 'wages' | 'fuel' | 'workshop' | 'other' | 'leasing' | 'estimate'; amount: number; fleet: number | null }
type Day = { date: string; label: string; status: 'trip' | 'workshop' | 'idle' | 'future'; trips: number; job: string | null }
type Event = { date: string; at: string; kind: keyof typeof EVENT; title: string; note: string; href: string | null }
export type Story = {
  steps: Step[]; causes: { title: string; note: string; impact: number }[]; profit: number | null; estimate: number
  fleetProfit: number; occupancy: number; days: Day[]; events: Event[]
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
const signed = (v: number) => `${v < 0 ? '−' : '+'}${jt(Math.abs(v))}`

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
              {' · '}median armada {signed(s.fleetProfit)}
            </span>
          </CardTitle>
        </CardHeader>
        {s.causes.length > 0 && (
          <CardContent className="grid gap-2 sm:grid-cols-3">
            {s.causes.map(c => (
              <div key={c.title} className="rounded-lg bg-muted/60 px-3 py-2">
                <div className="font-medium">{c.title}</div>
                <div className="text-sm text-muted-foreground">{c.note}</div>
                <div className={cn('mt-1 text-xs font-medium tabular-nums', c.impact < 0 ? 'text-red-600' : 'text-emerald-600')}>{signed(c.impact)} dibanding armada</div>
              </div>
            ))}
          </CardContent>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Dari pendapatan ke laba</CardTitle>
            <CardDescription>Angka abu di bawah = median armada untuk rit yang sama (leasing: median leasing).</CardDescription>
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

/** Income up, each cost down, the profit last; an open job's estimate hatched. Drawn to one scale. */
function Waterfall({ steps, net }: { steps: Step[]; net: number }) {
  let run = 0
  const bars = steps.map(st => {
    const from = run
    run = st.key === 'income' ? st.amount : run - st.amount
    return { ...st, from, to: run }
  })
  const all = [0, ...bars.flatMap(b => [b.from, b.to])]
  const hi = Math.max(...all), lo = Math.min(...all), span = hi - lo || 1
  const H = 170, W = 52, G = 10, top = 16
  const y = (v: number) => top + ((hi - v) / span) * H
  const width = (bars.length + 1) * (W + G)
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${H + top + 44}`} className="h-auto w-full min-w-[420px]" role="img" aria-label={`Pendapatan dikurangi biaya, laba ${signed(net)}`}>
        <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="6" className="fill-orange-400" /></pattern></defs>
        <line x1={0} x2={width} y1={y(0)} y2={y(0)} className="stroke-border" />
        {[...bars, { key: 'net' as const, amount: net, fleet: null, from: 0, to: net }].map((b, i) => {
          const x = i * (W + G) + G / 2, y1 = y(Math.max(b.from, b.to)), h = Math.max(2, Math.abs(y(b.from) - y(b.to)))
          const fill = b.key === 'income' ? 'fill-sky-600' : b.key === 'net' ? (net < 0 ? 'fill-red-500' : 'fill-emerald-500') : 'fill-orange-500'
          const value = b.key === 'income' || b.key === 'net' ? signed(b.amount) : `−${jt(b.amount)}`
          return (
            <g key={b.key}>
              <rect x={x} y={y1} width={W} height={h} rx={3} className={b.key === 'estimate' ? undefined : fill} fill={b.key === 'estimate' ? 'url(#hatch)' : undefined}>
                <title>{`${b.key === 'net' ? 'Laba' : STEP[b.key]}: ${rp(b.amount)}${b.fleet !== null ? ` · armada ${rp(b.fleet)}` : ''}`}</title>
              </rect>
              <text x={x + W / 2} y={y1 - 4} textAnchor="middle" className="fill-foreground text-[11px] tabular-nums">{value}</text>
              <text x={x + W / 2} y={H + top + 18} textAnchor="middle" className="fill-muted-foreground text-[11px]">{b.key === 'net' ? 'Laba' : STEP[b.key]}</text>
              {b.fleet !== null && <text x={x + W / 2} y={H + top + 34} textAnchor="middle" className="fill-muted-foreground text-[11px] tabular-nums">{jt(b.fleet)}</text>}
            </g>
          )
        })}
      </svg>
    </div>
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

/** Oldest first; a long scope shows its latest 30 until asked. */
function Chronology({ events }: { events: Event[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? events : events.slice(-30)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Kronologi</CardTitle>
        <CardDescription>Ritase, keluar-masuk bengkel, klaim solar dan biaya, urut tanggal.</CardDescription>
        {events.length > 30 && <CardAction><Button variant="ghost" size="sm" onClick={() => setAll(!all)}>{all ? '30 terakhir' : `Semua ${events.length}`}</Button></CardAction>}
      </CardHeader>
      <CardContent>
        {events.length === 0 ? <p className="text-sm text-muted-foreground">Tidak ada kejadian di rentang ini.</p> : (
          <ol className="relative grid gap-0 before:absolute before:top-2 before:bottom-2 before:left-[5.25rem] before:w-px before:bg-border">
            {shown.map((e, i) => {
              const [Icon, tone] = EVENT[e.kind]
              const title = e.href ? <Link href={e.href} className="hover:underline">{e.title}</Link> : e.title
              return (
                <li key={`${e.date}-${i}`} className="grid grid-cols-[4.5rem_1.5rem_1fr] items-start gap-2 py-1.5">
                  <span className="pt-0.5 text-right text-xs text-muted-foreground tabular-nums">{e.at}</span>
                  <span className={cn('relative z-10 flex size-6 items-center justify-center rounded-full', tone)}><Icon className="size-3.5" /></span>
                  <span className="min-w-0"><span className="text-sm font-medium">{title}</span><span className="block text-sm text-muted-foreground">{e.note}</span></span>
                </li>
              )
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
