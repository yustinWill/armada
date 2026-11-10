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
type Mode = ScopeValue['view']

const day = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd) } // local, no UTC shift
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => day(d).toLocaleDateString('id-ID', o)
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
/** Days only inside its month tile ("13–30"); the months when a period crosses one ("27 Okt–5 Nov"). */
const span = (p: PeriodChoice) => p.from.slice(0, 7) === p.to.slice(0, 7)
  ? `${fmt(p.from, { day: 'numeric' })}–${fmt(p.to, { day: 'numeric' })}`
  : `${fmt(p.from, { day: 'numeric', month: 'short' })}–${fmt(p.to, { day: 'numeric', month: 'short' })}`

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
  // one year at a time, so years of periods stay a 12-tile grid
  const years = [...new Set(periods.map(p => Number(p.from.slice(0, 4))))]
  const selectedYear = Number((periods.find(p => p.id === value.period)?.from ?? value.from ?? today()).slice(0, 4))
  const [year, setYear] = useState(selectedYear)

  const started = periods.filter(p => p.started)
  const at = started.findIndex(p => p.id === value.period)
  const step = (d: number) => started[at + d] && onPick({ period: started[at + d].id })
  const byMonth = periods.reduce<Record<string, PeriodChoice[]>>((g, p) => ((g[p.from.slice(0, 7)] ??= []).push(p), g), {})
  const months = Array.from({ length: 12 }, (_, m) => `${year}-${String(m + 1).padStart(2, '0')}`)

  return (
    <div className="flex items-center gap-1">
      {value.view === 'period' && <Button variant="ghost" size="icon-sm" aria-label="Periode sebelumnya" disabled={at <= 0} onClick={() => step(-1)}><ChevronLeft /></Button>}
      <Popover open={open} onOpenChange={o => (setOpen(o), o && (setMode(value.view), setYear(selectedYear)))}>
        <PopoverTrigger render={<Button variant="outline" className="max-w-[calc(100vw-6rem)] justify-between gap-2" aria-label="Periode atau rentang" />}>
          <span className="truncate">{value.label}</span> <ChevronDown className="size-4 opacity-60" />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[min(34rem,calc(100vw-2rem))] gap-3 p-4">
          {modes.length > 1 && <div role="tablist" className={cn('grid rounded-lg bg-muted p-0.5 text-sm', modes.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
            {([['period', 'Per periode'], ['all', 'Semua waktu'], ['range', 'Rentang tanggal']] as [Mode, string][]).filter(([m]) => modes.includes(m)).map(([m, label]) => (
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
            <div className="grid grid-cols-3 gap-x-3 gap-y-2.5 sm:grid-cols-4">
              {months.map(key => (
                <div key={key} className="grid content-start gap-1">
                  <div className={cn('text-xs font-medium', byMonth[key] ? 'text-foreground' : 'text-muted-foreground/50')}>{fmt(`${key}-01`, { month: 'short' })}</div>
                  {(byMonth[key] ?? []).map(p => {
                    const on = value.view === 'period' && p.id === value.period
                    return (
                      <button key={p.id} type="button" disabled={!p.started} onClick={() => pick({ period: p.id })}
                        title={`${p.name}${p.current ? ' · berjalan' : p.closed ? ' · terkunci' : !p.started ? ' · belum mulai' : ''}`}
                        className={cn('flex h-7 items-center justify-between gap-1 rounded-md px-2 text-sm tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                          on ? 'bg-primary text-primary-foreground' : 'bg-muted/70 hover:bg-muted')}>
                        {span(p)}
                        {p.current ? <span className={cn('size-1.5 rounded-full', on ? 'bg-primary-foreground' : 'bg-primary')} />
                          : p.closed ? <Check className="size-3 opacity-60" /> : null}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
            <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-primary" /> berjalan</span>
              <span className="inline-flex items-center gap-1"><Check className="size-3" /> ditutup</span>
              <span>· diatur di Pengaturan → Periode</span>
            </p>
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
