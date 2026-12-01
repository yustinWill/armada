import { Link } from '@inertiajs/react'
import { Ban, Flag, Fuel, Hourglass, type LucideIcon, LogIn, LogOut, Receipt, Truck as TruckIcon } from 'lucide-react'
import { cloneElement, type ReactNode, useState } from 'react'
import { DAY_CELL, DayGrid, DayNo } from '@/components/day-grid'
import { InfoTip } from '@/components/info-tip'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'

type Step = { key: 'income' | 'wages' | 'fuel' | 'workshop' | 'other' | 'leasing' | 'estimate'; amount: number; fleet: number | null }
type Day = { date: string; label: string; status: 'trip' | 'workshop' | 'idle' | 'future'; trips: number; job: string | null; since: string | null }
type Peer = { truck: string; trips: number; income: number; wages: number; fuel: number; workshop: number; other: number; profit: number }
type Part = { title: string; note: string; amount: number; href: string | null }
/** A driver of this truck in the scope: rit and tonnes of the finished trips. */
export type TruckDriver = { id: number; name: string; trips: number; tonnes: number }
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
export function TruckStory({ story: s, drivers, panel, onPanel }: { story: Story; drivers: TruckDriver[]; panel: Panel | null; onPanel: (p: Panel | null) => void }) {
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
        {(s.causes.length > 0 || s.fleetProfit !== null) && (
          <CardContent className={cn('grid gap-4', s.causes.length > 0 && s.fleetProfit !== null && 'lg:grid-cols-5')}>
            {s.causes.length > 0 && (
              <div className={cn('grid content-start gap-2', s.fleetProfit !== null ? 'lg:col-span-2' : 'sm:grid-cols-3')}>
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
              </div>
            )}
            {s.fleetProfit !== null && <div className={cn(s.causes.length > 0 && 'lg:col-span-3')}><Versus story={s} net={net} onPick={onPanel} /></div>}
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader><CardTitle>Hari per hari</CardTitle></CardHeader>
        <CardContent className="grid items-center gap-6 lg:grid-cols-2"><div><Days days={s.days} onPick={onPanel} /></div><DayMix story={s} /></CardContent>
      </Card>

      <StoryLog story={s} drivers={drivers} />
      <StoryPanel story={s} net={net} panel={panel} onPanel={onPanel} />
    </section>
  )
}

/**
 * This truck against the median of the other trucks that ran (user, 2026-11-27: as a graph, not only a hint): for each line two bars on one
 * scale, this truck's (red where it did worse, green where better) over the others' median for the same rit (grey), then the laba on its own
 * scale. The other trucks' list opens on hover; a row opens its records.
 */
function Versus({ story: s, net, onPick }: { story: Story; net: number; onPick: (p: Panel) => void }) {
  const flow = s.steps.filter(st => st.fleet !== null)
  const alone = s.steps.filter(st => st.fleet === null && st.key !== 'income') // leasing and the bill not yet made: no other truck to set them against
  const most = Math.max(1, ...flow.flatMap(st => [st.amount, st.fleet ?? 0]), ...alone.map(st => st.amount))
  const bar = (v: number, scale: number, tone: string) => <span className={cn('block h-2 rounded-sm', tone)} style={{ width: `${Math.max(0.8, (Math.abs(v) / scale) * 100)}%` }} />
  const row = (key: Panel, label: string, mine: number, other: number, scale: number, up: boolean) => {
    const delta = mine - other
    const good = up ? delta >= 0 : delta <= 0
    const btn = <button type="button" onClick={() => onPick(key)} className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[4.75rem_minmax(0,1fr)_8.5rem] items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted" />
    const body = <>
      <span>{label}</span>
      <span className="grid gap-1">{bar(mine, scale, good ? 'bg-emerald-500' : 'bg-red-500')}{bar(other, scale, 'bg-slate-300')}</span>
      <span className="text-right"><span className={cn('block font-medium tabular-nums', good ? 'text-emerald-700' : 'text-red-600')}>{signed(delta)}</span><span className="block text-xs whitespace-nowrap text-muted-foreground tabular-nums">{jt(mine)} / {jt(other)}</span></span>
    </>
    return <Tooltip key={key}><TooltipTrigger render={btn}>{body}</TooltipTrigger><TooltipContent className="max-w-xs"><Peers story={s} of={key as Compared} /></TooltipContent></Tooltip>
  }
  return (
    <div className="grid gap-1">
      <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Dibanding truk lain</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-emerald-500" /><span className="size-2.5 rounded-sm bg-red-500" /> truk ini</span>
        <span className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-slate-300" /> median truk lain, rit yang sama</span>
      </div>
      {flow.map(st => row(st.key as Panel, STEP[st.key], st.amount, st.fleet ?? 0, most, st.key === 'income'))}
      {alone.map(st => (
        <button key={st.key} type="button" onClick={() => onPick(st.key)} className="-mx-2 grid w-[calc(100%+1rem)] grid-cols-[4.75rem_minmax(0,1fr)_8.5rem] items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted">
          <span>{STEP[st.key]}</span>
          <span className="grid gap-1"><span className="block h-2 rounded-sm bg-orange-400" style={{ width: `${Math.max(0.8, (st.amount / most) * 100)}%`, ...(st.key === 'estimate' && { backgroundImage: 'repeating-linear-gradient(45deg, transparent 0 4px, rgb(255 255 255 / 0.55) 4px 8px)' }) }} /></span>
          <span className="text-right"><span className="block font-medium tabular-nums">{st.amount ? `−${jt(st.amount)}` : jt(0)}</span><span className="block text-xs text-muted-foreground">tanpa pembanding</span></span>
        </button>
      ))}
      <div className="mt-1 border-t pt-1">{row('net', 'Laba', net, s.fleetProfit ?? 0, Math.max(1, Math.abs(net), Math.abs(s.fleetProfit ?? 0)), true)}</div>
    </div>
  )
}

/** What the days of the scope were: the share that ran, stood in the workshop or idled, as figures and one bar (it was a subtitle line). */
function DayMix({ story: s }: { story: Story }) {
  const over = s.days.filter(d => d.status !== 'future')
  const n = (st: Day['status']) => over.filter(d => d.status === st).length
  const parts = [['Jalan', n('trip'), 'bg-sky-500'], ['Bengkel', n('workshop'), 'bg-orange-500'], ['Nganggur', n('idle'), 'bg-zinc-300']] as const
  return (
    <div className="grid content-center gap-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border bg-muted/30 px-3 py-2.5"><div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Okupansi</div><div className="text-2xl font-semibold tracking-tight tabular-nums">{pct(s.occupancy, 0, false)}</div><div className="text-xs text-muted-foreground">{n('trip')} hari jalan</div></div>
        {parts.slice(1).map(([label, count, dot]) => (
          <div key={label} className="rounded-lg border bg-muted/30 px-3 py-2.5"><div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase"><span className={cn('size-2 rounded-full', dot)} />{label}</div><div className="text-2xl font-semibold tracking-tight tabular-nums">{count}</div><div className="text-xs text-muted-foreground">hari</div></div>
        ))}
      </div>
      <span className="flex h-2.5 overflow-hidden rounded-full bg-muted">{parts.map(([label, count, dot]) => count > 0 && <span key={label} className={dot} style={{ width: `${(count / Math.max(1, over.length)) * 100}%` }} title={`${label} ${count} hari`} />)}</span>
    </div>
  )
}

/** The truck's calendar, coloured by what it did each day (the same tiles as the driver's and the fleet's); a day opens what happened. */
function Days({ days, onPick }: { days: Day[]; onPick: (p: Panel) => void }) {
  if (days.length === 0) return <p className="text-sm text-muted-foreground">Pilih periode.</p>
  const most = Math.max(1, ...days.map(d => d.trips))
  return (
    <>
      <DayGrid days={days} cell={d => (
        <button type="button" key={d.date} disabled={d.status === 'future'} onClick={() => onPick(`day:${d.date}`)} title={`${d.label}: ${d.status === 'trip' ? `${d.trips} rit` : d.status === 'workshop' ? `bengkel ${d.job}` : d.status === 'idle' ? 'nganggur' : 'belum lewat'}`}
          className={cn(DAY_CELL, 'enabled:cursor-pointer enabled:hover:ring-2 enabled:hover:ring-ring/50',
            d.status === 'trip' && 'ring-1 ring-sky-300/60 dark:ring-sky-700',
            d.status === 'workshop' && 'bg-orange-500 text-white',
            d.status === 'idle' && 'bg-muted/50 text-muted-foreground',
            d.status === 'future' && 'border border-dashed text-muted-foreground')}
          style={d.status === 'trip' ? { backgroundColor: `color-mix(in oklch, var(--color-sky-500) ${15 + 55 * (d.trips / most)}%, transparent)` } : undefined}>
          <DayNo date={d.date} />
          <span className={cn('text-base font-semibold tabular-nums', (d.status === 'idle' || d.status === 'future') && 'text-muted-foreground')}>{d.status === 'trip' ? d.trips : d.status === 'workshop' ? 'B' : '–'}</span>
          {d.status === 'trip' && <span className="text-[10px] leading-tight text-foreground/70">rit</span>}
        </button>
      )} />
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

const ritDaysConfig = { trips: { label: 'Rit', color: '#38bdf8' } } satisfies ChartConfig

/** This truck's rit per day in the scope (days already over): the total, the average a day worked and the last week against the week before. */
function RitDays({ days: all }: { days: Day[] }) {
  const days = all.filter(d => d.status !== 'future')
  if (days.length === 0) return null
  const sum = (list: Day[]) => list.reduce((n, d) => n + d.trips, 0)
  const ran = days.filter(d => d.trips > 0).length
  const [last, before] = [days.slice(-7), days.slice(-14, -7)]
  const change = before.length === 7 && sum(before) > 0 ? sum(last) / sum(before) - 1 : null
  const points = days.map(d => ({ label: d.label, trips: d.trips }))
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">Rit per hari <InfoTip>Rit selesai truk ini tiap hari yang sudah lewat. Hari di bengkel atau nganggur = 0. Tanda membandingkan 7 hari terakhir dengan 7 sebelumnya.</InfoTip></CardTitle>
        {change !== null && <CardAction><span className={cn('rounded-full px-2.5 py-1 text-xs font-medium tabular-nums', change >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700')}>{change >= 0 ? '▲' : '▼'} {pct(Math.abs(change), 0, false)}</span></CardAction>}
      </CardHeader>
      <CardContent className="grid gap-2">
        <div className="flex items-baseline gap-2"><span className="text-3xl font-semibold tracking-tight tabular-nums">{num(sum(days))}</span><span className="text-sm text-muted-foreground">rit · {ran ? num(sum(days) / ran, 1) : '–'} per hari jalan</span></div>
        <ChartContainer config={ritDaysConfig} className="aspect-auto h-28 w-full">
          <BarChart data={points}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} fontSize={10} />
            <YAxis tickLine={false} axisLine={false} width={18} allowDecimals={false} fontSize={10} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="trips" fill="var(--color-trips)" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

/** The kinds of event the log can be narrowed to: its tile on the side, and which of the chronology's lines it keeps. */
const GROUPS = {
  trip: { label: 'Ritase', kinds: ['trip', 'jalan', 'batal'], tone: EVENT.trip[1], icon: Flag },
  solar: { label: 'Klaim solar', kinds: ['solar'], tone: EVENT.solar[1], icon: Fuel },
  bengkel: { label: 'Bengkel', kinds: ['masuk', 'keluar', 'bengkel'], tone: EVENT.masuk[1], icon: LogIn },
  biaya: { label: 'Biaya lain', kinds: ['biaya'], tone: EVENT.biaya[1], icon: Receipt },
} as const satisfies Record<string, { label: string; kinds: readonly string[]; tone: string; icon: LucideIcon }>
type Group = keyof typeof GROUPS

/**
 * The chronology with what is beside it (user, 2026-11-27: it did not need the full width): four tiles that count each kind of event and
 * narrow the chronology to it, and the workshop jobs of the scope with what they were billed.
 */
function StoryLog({ story: s, drivers }: { story: Story; drivers: TruckDriver[] }) {
  const [group, setGroup] = useState<Group | null>(null)
  const of = (g: Group) => s.events.filter(e => (GROUPS[g].kinds as readonly string[]).includes(e.kind))
  const total = (rows: Part[]) => rows.reduce((n, r) => n + r.amount, 0)
  const tonnes = of('trip').reduce((n, e) => n + (e.tonnes ?? 0), 0)
  const stat: Record<Group, [number, string]> = {
    trip: [of('trip').length, `${num(tonnes, 1)} t`],
    solar: [of('solar').length, jt(total(s.parts.fuel))],
    bengkel: [s.events.filter(e => e.kind === 'keluar' || e.kind === 'bengkel').length, `${s.days.filter(d => d.status === 'workshop').length} hari`],
    biaya: [of('biaya').length, jt(total(s.parts.other))],
  }
  return (
    <div className="grid items-start gap-4 lg:grid-cols-5">
      <div className="lg:col-span-3"><Chronology events={group ? of(group) : s.events} label={group ? GROUPS[group].label : null} onClear={() => setGroup(null)} /></div>
      <div className="grid gap-4 lg:sticky lg:top-20 lg:col-span-2">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2">Kejadian <InfoTip>Jumlah tiap jenis kejadian di rentang ini. Klik satu untuk menyaring kronologi; klik lagi untuk melepasnya.</InfoTip></CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-2">
            {(Object.keys(GROUPS) as Group[]).map(g => {
              const { label, tone, icon: Icon } = GROUPS[g]
              const [n, note] = stat[g]
              return (
                <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(group === g ? null : g)}
                  className={cn('grid gap-1 rounded-lg border p-3 text-left transition-colors hover:bg-muted/60', group === g && 'border-foreground/30 bg-muted/60 ring-1 ring-foreground/20', n === 0 && 'opacity-60')}>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground"><span className={cn('grid size-6 place-items-center rounded-full', tone)}><Icon className="size-3.5" /></span>{label}</span>
                  <span className="text-2xl font-semibold tracking-tight tabular-nums">{num(n)}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{n ? note : 'tidak ada'}</span>
                </button>
              )
            })}
          </CardContent>
        </Card>
        {s.parts.workshop.length > 0 && (
          <Card>
            <CardHeader><CardTitle>Bengkel di rentang ini</CardTitle></CardHeader>
            <CardContent>
              <ul className="divide-y">
                {s.parts.workshop.map((r, i) => (
                  <li key={`${r.title}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-2 text-sm">
                    <span className="truncate font-medium">{r.href ? <Link href={r.href} className="hover:underline">{r.title}</Link> : r.title}</span>
                    <span className="font-semibold tabular-nums">{rp(r.amount)}</span>
                    <span className="col-span-2 truncate text-xs text-muted-foreground">{r.note}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-1 flex justify-between border-t pt-2 text-sm font-semibold"><span>Jumlah</span><span className="tabular-nums">{rp(total(s.parts.workshop))}</span></div>
            </CardContent>
          </Card>
        )}
        <RitDays days={s.days} />
        {drivers.length > 0 && (
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2">Sopir <InfoTip>Sopir yang membawa truk ini di rentang ini, menurut ritase selesai. Klik satu untuk melihat hitungannya.</InfoTip></CardTitle></CardHeader>
            <CardContent>
              <ul className="grid gap-2.5">
                {drivers.slice(0, 5).map(d => (
                  <li key={d.id}>
                    <Link href={route('hauling.drivers.show', { company: 'HL', contact: d.id })} className="-mx-2 grid gap-1 rounded-lg px-2 py-1 hover:bg-muted/60">
                      <span className="flex items-baseline justify-between gap-3 text-sm"><span className="truncate font-medium">{d.name}</span><span className="shrink-0 tabular-nums text-muted-foreground"><b className="font-semibold text-foreground">{num(d.trips)}</b> rit · {num(d.tonnes, 0)} t</span></span>
                      <span className="h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-sky-400" style={{ width: `${(d.trips / Math.max(1, drivers[0].trips)) * 100}%` }} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
              {drivers.length > 5 && <p className="mt-2 text-xs text-muted-foreground">+{drivers.length - 5} sopir lain di tabel Sopir di bawah</p>}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}

/** Newest first (user, 2026-11-27); a long scope shows its latest 30 lines until asked. */
function Chronology({ events, label, onClear }: { events: Event[]; label: string | null; onClear: () => void }) {
  const [all, setAll] = useState(false)
  const rows = byDay(events).reverse()
  const name = (e: Event) => (e.href ? <Link href={e.href} className="hover:underline">{e.title}</Link> : e.title)
  const sum = (trips: Event[], k: 'tonnes' | 'income') => trips.reduce((n, t) => n + (t[k] ?? 0), 0)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">Kronologi
          <InfoTip>Ritase, keluar-masuk bengkel, klaim solar dan biaya, urut tanggal. Ritase sehari digabung; klik untuk rinciannya.</InfoTip>
          {label && <button type="button" onClick={onClear} className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium hover:bg-muted/70">{label} ✕</button>}
        </CardTitle>
        {rows.length > 30 && <CardAction><Button variant="ghost" size="sm" onClick={() => setAll(!all)}>{all ? '30 terakhir' : `Semua ${rows.length}`}</Button></CardAction>}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">Tidak ada kejadian di rentang ini.</p> : (
          <ol className="relative grid before:absolute before:top-2 before:bottom-2 before:left-[5.25rem] before:w-px before:bg-border">
            {(all ? rows : rows.slice(0, 30)).map(({ event: e, trips }, i) => {
              const [Icon, tone] = EVENT[e.kind]
              return (
                <li key={`${e.date}-${i}`} className="grid grid-cols-[4rem_1.5rem_minmax(0,1fr)] items-start gap-2.5 rounded-lg py-1.5 pr-2 hover:bg-muted/40">
                  <span className="pt-0.5 text-right text-xs text-muted-foreground tabular-nums">{e.at}</span>
                  <span className={cn('relative z-10 flex size-6 items-center justify-center rounded-full ring-4 ring-card', tone)}><Icon className="size-3.5" /></span>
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
        {rows.map(r => <li key={r.truck} className="flex justify-between gap-4"><span>{r.truck}{of !== 'trips' && <span className="text-muted-foreground"> · {r.trips} rit</span>}</span><span className="tabular-nums">{show(r.value)}{perRit && '/rit'}</span></li>)}
      </ul>
      <p className="flex justify-between gap-4 border-t border-current/20 pt-1.5 font-semibold"><span>Median</span><span className="tabular-nums">{show(mid)}{perRit && '/rit'}</span></p>
      {perRit && <p className="flex justify-between gap-4"><span>× {s.trips} rit truk ini</span><span className="tabular-nums">{rp(mid * s.trips)}</span></p>}
    </div>
  )
}

const Hint = ({ tip, children }: { tip: ReactNode; children: ReactNode }) => (
  <Tooltip><TooltipTrigger render={<button type="button" className="cursor-help underline decoration-dotted underline-offset-4" />}>{children}</TooltipTrigger><TooltipContent className="max-w-xs">{tip}</TooltipContent></Tooltip>
)
