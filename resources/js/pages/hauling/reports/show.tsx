import { type PeriodChoice, PeriodFilter, type ScopeValue } from '@/components/period-picker'
import { ArrowDown, ArrowUp, Download, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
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
  report: string; title: string; description: string; period: string; scope: ScopeValue; choices: PeriodChoice[]
  columns: { key: string; label: string; type: Type }[]
  rows: Record<string, string | number | boolean | null>[]
  totals: [string, number, Type, 'good' | 'bad' | null][]
}

/** A period report: totals on top, a sortable and searchable table, and a CSV for Excel. */
export default function Report({ report, title, description, period, scope, choices, columns, rows, totals }: Props) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)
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
    <AppLayout title={title} active="Laporan" description={description}
      actions={<>
        <PeriodFilter scope={scope} periods={choices} filters={{}} modes={['period']} />
        <Button variant="outline" render={<a href={route('hauling.reports.csv', { report, period })} />}><Download /> Excel (CSV)</Button>
      </>}>
      <Figures items={totals.map(([label, value, type, tone]) => ({ label, value: type === 'variance' ? pct(value) : cell(type, value) as string, tone: tone ?? (type === 'variance' && value > 0.1 ? 'bad' : undefined) }))} />
      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex justify-end border-b p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari…" className="w-64 pl-8" />
          </div>
        </div>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            {columns.map(c => (
              <TableHead key={c.key} className={cn('first:pl-4', c.type !== 'text' && 'text-right')}>
                <button type="button" className="inline-flex items-center gap-1 hover:text-foreground"
                  onClick={() => setSort(s => ({ key: c.key, dir: s?.key === c.key ? (-s.dir as 1 | -1) : -1 }))}>
                  {c.label}{sort?.key === c.key && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                </button>
              </TableHead>
            ))}
          </TableRow></TableHeader>
          <TableBody>
            {shown.length === 0 && <TableRow><TableCell colSpan={columns.length} className="py-10 text-center text-muted-foreground">Tidak ada data untuk periode ini.</TableCell></TableRow>}
            {shown.map((r, i) => (
              <TableRow key={i}>
                {columns.map(c => <TableCell key={c.key} className={cn('first:pl-4 first:font-semibold', c.type !== 'text' && 'text-right tabular-nums')}>{cell(c.type, r[c.key])}</TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </AppLayout>
  )
}
