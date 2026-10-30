import { Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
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
const span = (p: PeriodChoice) => `${fmt(p.from, { day: 'numeric' })}–${fmt(p.to, { day: 'numeric', month: 'short' })}`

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
export function PeriodPicker({ value, periods, onPick }: { value: ScopeValue; periods: PeriodChoice[]; onPick: (q: Record<string, string>) => void }) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<Mode>(value.view)
  const [from, setFrom] = useState(value.from ?? today())
  const [to, setTo] = useState(value.to ?? today())
  const pick = (q: Record<string, string>) => (setOpen(false), onPick(q))

  const started = periods.filter(p => p.started)
  const at = started.findIndex(p => p.id === value.period)
  const step = (d: number) => started[at + d] && onPick({ period: started[at + d].id })
  const months = Object.entries(periods.reduce<Record<string, PeriodChoice[]>>((g, p) => ((g[p.from.slice(0, 7)] ??= []).push(p), g), {}))

  return (
    <div className="flex items-center gap-1">
      {value.view === 'period' && <Button variant="ghost" size="icon-sm" aria-label="Periode sebelumnya" disabled={at <= 0} onClick={() => step(-1)}><ChevronLeft /></Button>}
      <Popover open={open} onOpenChange={o => (setOpen(o), o && setMode(value.view))}>
        <PopoverTrigger render={<Button variant="outline" className="max-w-80 justify-between gap-2" aria-label="Periode atau rentang" />}>
          <span className="truncate">{value.label}</span> <ChevronDown className="size-4 opacity-60" />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[min(30rem,calc(100vw-2rem))] gap-3 p-4">
          <div role="tablist" className="grid grid-cols-3 rounded-lg bg-muted p-0.5 text-sm">
            {([['period', 'Per periode'], ['all', 'Semua waktu'], ['range', 'Rentang tanggal']] as [Mode, string][]).map(([m, label]) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => (m === 'all' ? pick({ view: 'all' }) : setMode(m))}
                className={cn('rounded-md px-2 py-1.5 font-medium transition-colors', mode === m ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
                {label}
              </button>
            ))}
          </div>

          {mode === 'period' && <>
            <div className="flex items-baseline justify-between">
              <div className="font-semibold">Periode</div>
              {periods.length > 0 && <div className="text-xs text-muted-foreground">{fmt(periods[0].from, { month: 'short', year: 'numeric' })} – {fmt(periods.at(-1)!.to, { month: 'short', year: 'numeric' })}</div>}
            </div>
            <div className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
              {months.map(([key, ps]) => (
                <div key={key} className="grid gap-1 rounded-lg border p-2">
                  <div className="text-xs font-medium text-muted-foreground">{fmt(ps[0].from, { month: 'long', year: 'numeric' })}</div>
                  {ps.map(p => {
                    const on = value.view === 'period' && p.id === value.period
                    return (
                      <button key={p.id} type="button" disabled={!p.started} title={p.name} onClick={() => pick({ period: p.id })}
                        className={cn('rounded-md border px-2 py-1 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                          on ? 'border-primary bg-primary text-primary-foreground' : p.current ? 'border-primary/60 hover:bg-muted' : 'border-transparent bg-muted/60 hover:bg-muted')}>
                        <div className="font-medium tabular-nums">{span(p)}</div>
                        <div className={cn('flex items-center gap-1 text-[11px]', on ? 'opacity-80' : 'text-muted-foreground')}>
                          {p.current ? 'berjalan' : !p.started ? 'belum mulai' : p.closed ? <><Check className="size-3" /> ditutup</> : p.name}
                        </div>
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Periode diatur di Pengaturan → Periode; yang belum mulai belum bisa dipilih.</p>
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
