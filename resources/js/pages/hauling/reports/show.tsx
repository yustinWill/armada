import { type PeriodChoice, PeriodFilter, type ScopeValue } from '@/components/period-picker'
import { ArrowDown, ArrowUp, ChevronRight, Download, Search } from 'lucide-react'
import { Fragment, useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Option } from '@/types'
import { Figures } from '../period-tools'

type Type = 'text' | 'num' | 'num1' | 'num2' | 'pct' | 'money' | 'profit' | 'variance' | 'jt'
type Props = {
  report: string; title: string; period: string; scope: ScopeValue; choices: PeriodChoice[]
  columns: { key: string; label: string; type: Type }[]
  // Laba per Truk: each truck's routes (Lark's "Report Houling"), opened under its row
  rows: (Record<string, string | number | boolean | null> & { routes?: Record<string, string | number>[] })[]
  totals: [string, number, Type, 'good' | 'bad' | null][]
}

/** A period report: totals on top, a sortable and searchable table, and a CSV for Excel. */
export default function Report({ report, title, period, scope, choices, columns, rows, totals }: Props) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)
  const [open, setOpen] = useState<Set<unknown>>(new Set())
  const nested = rows.some(r => r.routes?.length)
  const allOpen = nested && rows.every(r => !r.routes?.length || open.has(r[columns[0].key]))
  const toggle = (k: unknown) => setOpen(s => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n })
  const shown = useMemo(() => {
    const list = rows.filter(r => !q || columns.some(c => c.type === 'text' && String(r[c.key] ?? '').toLowerCase().includes(q.toLowerCase())))
    return sort ? [...list].sort((a, b) => ((a[sort.key] ?? 0) > (b[sort.key] ?? 0) ? 1 : -1) * sort.dir) : list
  }, [rows, q, sort, columns])

  const cell = (type: Type, v: unknown) => {
    const n = Number(v ?? 0)
    switch (type) {
      case 'num': return num(n)
      case 'num1': return num(n, 1)
      case 'num2': return num(n, 2)
      case 'pct': return pct(n, 0, false)
      case 'jt': return jt(n)
      case 'money': return n ? rp(n) : '–'
      case 'profit': return <span className={cn('font-semibold', n < 0 ? 'text-red-600' : 'text-emerald-600')}>{rp(n)}</span>
      case 'variance': return <Badge variant={n > 0.1 ? 'destructive' : 'secondary'}>{pct(n)}</Badge>
      default: return String(v ?? '–')
    }
  }

  return (
    <AppLayout title={title} active="Laporan"
      actions={<>
        <PeriodFilter scope={scope} periods={choices} filters={{}} modes={['period', 'month']} />
        <Button variant="outline" render={<a href={route('hauling.reports.csv', period ? { report, period } : { report, view: 'range', from: scope.from, to: scope.to })} />}><Download /> Excel (CSV)</Button>
      </>}>
      <Figures items={totals.map(([label, value, type, tone]) => ({ label, value: type === 'variance' ? pct(value) : cell(type, value) as string, tone: tone ?? (type === 'variance' && value > 0.1 ? 'bad' : undefined) }))} />
      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex items-center justify-end gap-2 border-b p-3">
          {nested && <Button variant="ghost" size="sm" onClick={() => setOpen(allOpen ? new Set() : new Set(rows.map(r => r[columns[0].key])))}>
            <ChevronRight className={cn('transition-transform', allOpen && 'rotate-90')} /> {allOpen ? 'Tutup semua rute' : 'Buka semua rute'}
          </Button>}
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari…" className="w-64 pl-8" />
          </div>
        </div>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            {columns.map(c => (
              <TableHead key={c.key} className={cn('first:pl-4', c.type !== 'text' && 'text-right')}>
                <button type="button" className="inline-flex items-center gap-1 hover:text-foreground pointer-coarse:-my-2 pointer-coarse:py-2"
                  onClick={() => setSort(s => ({ key: c.key, dir: s?.key === c.key ? (-s.dir as 1 | -1) : -1 }))}>
                  {c.label}{sort?.key === c.key && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                </button>
              </TableHead>
            ))}
          </TableRow></TableHeader>
          <TableBody>
            {shown.length === 0 && <TableRow><TableCell colSpan={columns.length} className="py-10 text-center text-muted-foreground">Tidak ada data di rentang ini.</TableCell></TableRow>}
            {shown.map((r, i) => {
              const k = r[columns[0].key]
              const routes = r.routes ?? []
              return (
                <Fragment key={i}>
                  <TableRow>
                    {columns.map((c, j) => <TableCell key={c.key} className={cn('first:pl-4 first:font-semibold', c.type !== 'text' && 'text-right tabular-nums')}>
                      {j === 0 && routes.length > 0
                        ? <button type="button" onClick={() => toggle(k)} className="-ml-1 inline-flex items-center gap-1 hover:text-primary" aria-expanded={open.has(k)}>
                            <ChevronRight className={cn('size-4 text-muted-foreground transition-transform', open.has(k) && 'rotate-90')} />{cell(c.type, r[c.key])}
                          </button>
                        : cell(c.type, r[c.key])}
                    </TableCell>)}
                  </TableRow>
                  {open.has(k) && routes.map(rt => (
                    <TableRow key={String(rt.route)} className="bg-muted/30 text-muted-foreground hover:bg-muted/40">
                      {columns.map((c, j) => <TableCell key={c.key} className={cn('first:pl-10', c.type !== 'text' && 'text-right tabular-nums')}>
                        {j === 0 ? rt.route : c.key in rt ? cell(c.type, rt[c.key]) : ''}
                      </TableCell>)}
                    </TableRow>
                  ))}
                </Fragment>
              )
            })}
          </TableBody>
        </Table>
      </Card>
    </AppLayout>
  )
}
