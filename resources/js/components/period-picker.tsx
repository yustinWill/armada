import { Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { router } from '@inertiajs/react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { today } from '@/lib/format'
import { cn } from '@/lib/utils'

/** A period from master data (Pengaturan → Periode), oldest first. */
export type PeriodChoice = { id: string; name: string; from: string; to: string; closed: boolean; started: boolean; current: boolean }
/** What the page's figures cover now. */
export type ScopeValue = { view: 'period' | 'all' | 'range'; period: string | null; from: string | null; to: string | null; label: string }
type Mode = ScopeValue['view'] | 'month'

const day = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd) } // local, no UTC shift
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => day(d).toLocaleDateString('id-ID', o)
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** A period's dates with their months, so one crossing a month reads whole: "28 Okt – 27 Nov". */
const span = (p: PeriodChoice) => `${fmt(p.from, { day: 'numeric', month: 'short' })} – ${fmt(p.to, { day: 'numeric', month: 'short' })}`
const yearDays = (y: number) => (new Date(y, 11, 31).getTime() - new Date(y, 0, 1).getTime()) / 864e5 + 1
const dayOfYear = (d: string, y: number) => (day(d).getTime() - new Date(y, 0, 1).getTime()) / 864e5
/** Last day of a month, or today in the running month. */
const monthEnd = (y: number, m: number) => { const last = iso(new Date(y, m + 1, 0)); return last > today() ? today() : last }

/** Quick ranges for "Rentang tanggal". */
function presets(): [string, string, string][] {
  const t = day(today())
  const y = t.getFullYear(), m = t.getMonth()
  return [
    ['Bulan ini', iso(new Date(y, m, 1)), iso(t)],
    ['Bulan lalu', iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))],
    ['30 hari terakhir', iso(new Date(y, m, t.getDate() - 29)), iso(t)],
    ['Tahun ini', iso(new Date(y, 0, 1)), iso(t)],
  ]
}

/**
 * One control for what a page's figures cover (user, 2026-10-30, after a month-grid reference): ‹ period › arrows step
 * through the periods; the popover picks a period from month tiles (berjalan / ditutup / belum mulai), Semua waktu, or a
 * date range with quick presets. `onPick` gets the query to load: {period}, {view: 'all'} or {view: 'range', from, to}.
 */
export function PeriodPicker({ value, periods, onPick, modes = ['period', 'all', 'range'] }: {
  value: ScopeValue; periods: PeriodChoice[]; onPick: (q: Record<string, string>) => void
  /** what the page can show: a document made per period (slips, payroll) offers only ['period'] */
  modes?: Mode[]
}) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<Mode>(value.view)
  const [from, setFrom] = useState(value.from ?? today())
  const [to, setTo] = useState(value.to ?? today())
  const pick = (q: Record<string, string>) => (setOpen(false), onPick(q))
  // Per bulan is a date range of one calendar month: only where the page takes a range (user, 2026-11-13)
  const tabs = ([['period', 'Per periode'], ['month', 'Per bulan'], ['all', 'Semua waktu'], ['range', 'Rentang']] as [Mode, string][])
    .filter(([m]) => modes.includes(m === 'month' ? 'range' : m))
  // one year at a time, so years of periods stay a 12-tile grid
  const years = [...new Set(periods.map(p => Number(p.from.slice(0, 4))))]
  const selectedYear = Number((periods.find(p => p.id === value.period)?.from ?? value.from ?? today()).slice(0, 4))
  const [year, setYear] = useState(selectedYear)
  // a range that is exactly one calendar month opens on Per bulan
  const wholeMonth = value.view === 'range' && !!value.from && !!value.to && value.from.endsWith('-01') && value.to === monthEnd(Number(value.from.slice(0, 4)), Number(value.from.slice(5, 7)) - 1)

  const started = periods.filter(p => p.started)
  const at = started.findIndex(p => p.id === value.period)
  const step = (d: number) => started[at + d] && onPick({ period: started[at + d].id })
  const yearPeriods = periods.filter(p => p.from.slice(0, 4) <= String(year) && p.to.slice(0, 4) >= String(year)).slice().reverse()
  const months = Array.from({ length: 12 }, (_, m) => `${year}-${String(m + 1).padStart(2, '0')}`)

  return (
    <div className="flex items-center gap-1">
      {value.view === 'period' && <Button variant="ghost" size="icon-sm" aria-label="Periode sebelumnya" disabled={at <= 0} onClick={() => step(-1)}><ChevronLeft /></Button>}
      <Popover open={open} onOpenChange={o => (setOpen(o), o && (setMode(wholeMonth ? 'month' : value.view), setYear(selectedYear)))}>
        <PopoverTrigger render={<Button variant="outline" className="max-w-[calc(100vw-6rem)] justify-between gap-2" aria-label="Periode atau rentang" />}>
          <span className="truncate">{value.label}</span> <ChevronDown className="size-4 opacity-60" />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[min(34rem,calc(100vw-2rem))] gap-3 p-4">
          {tabs.length > 1 && <div role="tablist" className="grid auto-cols-fr grid-flow-col rounded-lg bg-muted p-0.5 text-sm">
            {tabs.map(([m, label]) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => (m === 'all' ? pick({ view: 'all' }) : setMode(m))}
                className={cn('rounded-md px-2 py-1.5 font-medium transition-colors', mode === m ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
                {label}
              </button>
            ))}
          </div>}

          {mode === 'period' && <>
            <div className="flex items-center justify-between">
              <div className="font-semibold">Periode</div>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon-sm" aria-label="Tahun sebelumnya" disabled={year <= Math.min(...years)} onClick={() => setYear(year - 1)}><ChevronLeft /></Button>
                <span className="w-12 text-center text-sm font-medium tabular-nums">{year}</span>
                <Button variant="ghost" size="icon-sm" aria-label="Tahun berikutnya" disabled={year >= Math.max(...years)} onClick={() => setYear(year + 1)}><ChevronRight /></Button>
              </div>
            </div>
            {/* one row per period with a 12-month track: a period crossing months shows as one bar across them */}
            <div className="grid grid-cols-[minmax(0,1fr)_9rem] gap-x-3 px-2 text-[10px] text-muted-foreground uppercase sm:grid-cols-[minmax(0,1fr)_20rem]">
              <span />
              {/* the track's months by name (user, 2026-11-13: single letters J F M … were hard to read); a phone shows every third */}
              <span className="grid grid-cols-12 text-center normal-case">{months.map((k, i) => <span key={k} className={cn(i % 3 && 'invisible sm:visible')}>{fmt(`${k}-01`, { month: 'short' })}</span>)}</span>
            </div>
            <div className="grid max-h-80 gap-1 overflow-y-auto">
              {yearPeriods.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Tidak ada periode di {year}.</p>}
              {yearPeriods.map(p => {
                const on = value.view === 'period' && p.id === value.period
                const total = yearDays(year)
                const left = Math.max(0, dayOfYear(p.from, year)), right = Math.min(total, dayOfYear(p.to, year) + 1)
                return (
                  <button key={p.id} type="button" disabled={!p.started} onClick={() => pick({ period: p.id })}
                    className={cn('grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-x-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 sm:grid-cols-[minmax(0,1fr)_20rem]',
                      on ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 font-medium">{p.name}
                        {p.current ? <span className={cn('size-1.5 shrink-0 rounded-full', on ? 'bg-primary-foreground' : 'bg-primary')} /> : p.closed ? <Check className="size-3 shrink-0 opacity-60" /> : null}
                      </span>
                      <span className={cn('block text-xs tabular-nums', on ? 'opacity-80' : 'text-muted-foreground')}>{span(p)}{!p.started && ' · belum mulai'}</span>
                    </span>
                    <span className={cn('relative h-2 rounded-full', on ? 'bg-primary-foreground/25' : 'bg-muted')}>
                      {/* month dividers, then the period itself */}
                      {months.slice(1).map(k => <span key={k} className={cn('absolute inset-y-0 w-px', on ? 'bg-primary-foreground/30' : 'bg-background')} style={{ left: `${(dayOfYear(`${k}-01`, year) / total) * 100}%` }} aria-hidden />)}
                      <span className={cn('absolute inset-y-0 rounded-full', on ? 'bg-primary-foreground' : p.current ? 'bg-primary' : 'bg-foreground/40')}
                        style={{ left: `${(left / total) * 100}%`, width: `${Math.max(1, ((right - left) / total) * 100)}%` }} />
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-primary" /> berjalan</span>
              <span className="inline-flex items-center gap-1"><Check className="size-3" /> ditutup</span>
              <span>· diatur di Pengaturan → Periode</span>
            </p>
          </>}

          {mode === 'month' && <>
            <div className="flex items-center justify-between">
              <div className="font-semibold">Bulan</div>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon-sm" aria-label="Tahun sebelumnya" disabled={year <= Math.min(...years)} onClick={() => setYear(year - 1)}><ChevronLeft /></Button>
                <span className="w-12 text-center text-sm font-medium tabular-nums">{year}</span>
                <Button variant="ghost" size="icon-sm" aria-label="Tahun berikutnya" disabled={year >= Number(today().slice(0, 4))} onClick={() => setYear(year + 1)}><ChevronRight /></Button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {months.map((k, m) => {
                const from = `${k}-01`, future = from > today()
                const on = value.view === 'range' && value.from === from && value.to === monthEnd(year, m)
                return (
                  <button key={k} type="button" disabled={future} onClick={() => pick({ view: 'range', from, to: monthEnd(year, m) })}
                    className={cn('h-10 rounded-md text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40', on ? 'bg-primary text-primary-foreground' : 'bg-muted/70 hover:bg-muted')}>
                    {fmt(from, { month: 'long' })}
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-muted-foreground">Tanggal 1 sampai akhir bulan (bulan berjalan: sampai hari ini), tidak mengikuti batas periode.</p>
          </>}

          {mode === 'range' && <>
            <div className="flex flex-wrap gap-1.5">
              {presets().map(([label, f, t]) => (
                <Button key={label} variant="outline" size="sm" onClick={() => (setFrom(f), setTo(t))}>{label}</Button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Input type="date" aria-label="Dari" value={from} max={to} onChange={e => setFrom(e.target.value)} />
              <span className="text-muted-foreground">–</span>
              <Input type="date" aria-label="Sampai" value={to} min={from} onChange={e => setTo(e.target.value)} />
            </div>
            <Button disabled={!from || !to} onClick={() => pick({ view: 'range', from, to })}>Terapkan</Button>
          </>}
        </PopoverContent>
      </Popover>
      {value.view === 'period' && <Button variant="ghost" size="icon-sm" aria-label="Periode berikutnya" disabled={at < 0 || at >= started.length - 1} onClick={() => step(1)}><ChevronRight /></Button>}
    </div>
  )
}

/** The standard period picker on a list (user, 2026-11-03): it replaces the list's scope (?period, ?view, ?from, ?to) and keeps its other filters. */
export function PeriodFilter({ scope, periods, filters, modes }: { scope: ScopeValue; periods: PeriodChoice[]; filters: Record<string, unknown>; modes?: ScopeValue['view'][] }) {
  const rest = Object.fromEntries(Object.entries(filters).filter(([k]) => !['view', 'period', 'from', 'to', 'page'].includes(k)))
  return <PeriodPicker value={scope} periods={periods} modes={modes} onPick={q => router.get(location.pathname, { ...rest, ...q } as Record<string, string>, { preserveState: true, replace: true })} />
}
