import type { ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Co, type Col, OwnerLayout, ReportTable } from './parts'
import { AGE_LEGEND } from '@/components/status-legend'

type Row = { company: string; contact: string; doc: string; date: string; due: string; amount: number; paid: number; open: number; late: number; age: string; ic: boolean; note: string | null }
type Props = { rows: Row[]; ages: Record<string, string>; today: string }

const day = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
const NAMES: Record<string, string> = { HL: 'Hauling', WS: 'Bengkel', KT: 'Kantin' }

const cols: Col<Row>[] = [
  { key: 'doc', label: 'Dokumen', cell: r => <><span className="font-mono text-xs">{r.doc}</span>{r.note && <div className="text-xs text-muted-foreground">{r.note}</div>}</> },
  { key: 'date', label: 'Tanggal', cell: r => day(r.date) },
  { key: 'due', label: 'Jatuh tempo', cell: r => day(r.due) },
  { key: 'amount', label: 'Nilai', num: true, total: true, cell: r => rp(r.amount) },
  { key: 'paid', label: 'Dibayar', num: true, total: true, cell: r => (r.paid ? rp(r.paid) : '–') },
  { key: 'open', label: 'Sisa', num: true, total: true, cell: r => <span className="font-semibold">{rp(r.open)}</span> },
  { key: 'late', label: 'Umur', legend: AGE_LEGEND.slice(0, 3), cell: r => (
    <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', r.late > 0 ? 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300' : 'bg-muted text-muted-foreground')}>
      {r.late > 0 ? `lewat ${r.late} hari` : r.late === 0 ? 'jatuh tempo hari ini' : `${-r.late} hari lagi`}
    </span>
  ) },
]

export default function OwnerReceivables({ rows, ages, today }: Props) {
  const keys = Object.keys(ages)
  const companies = ['HL', 'WS', 'KT']
  const cell = (co: string | null, age: string | null) => rows.filter(r => (!co || r.company === co) && (!age || r.age === age)).reduce((s, r) => s + r.open, 0)
  const groups = Object.values(rows.reduce<Record<string, { key: string; label: ReactNode; text: string; rows: Row[]; open: number }>>((g, r) => {
    const key = `${r.company}|${r.contact}`
    g[key] ??= { key, label: <><Co code={r.company} /> {r.contact}{r.ic && <span className="ml-1 text-xs font-normal text-muted-foreground">· antarperusahaan</span>}</>, text: `${r.company} ${NAMES[r.company]} ${r.contact}`, rows: [], open: 0 }
    g[key].rows.push(r)
    g[key].open += r.open
    return g
  }, {})).sort((a, b) => b.open - a.open)

  return (
    <OwnerLayout title="Piutang" active="Keuangan" withPeriod={false}
      description={`Piutang pelanggan yang belum lunas di tiga perusahaan, umur per ${day(today)}. Kredit kantin tanpa termin: jatuh tempo di hari jualnya.`}>
      <Card className="gap-0 py-0">
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Perusahaan</TableHead>
            {keys.map(k => <TableHead key={k} className="text-right">{ages[k]}</TableHead>)}
            <TableHead className="pr-4 text-right">Total</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {companies.map(co => (
              <TableRow key={co}>
                <TableCell className="pl-4"><Co code={co} /> {NAMES[co]}</TableCell>
                {keys.map(k => <TableCell key={k} className={cn('text-right tabular-nums', k !== 'current' && cell(co, k) > 0 && 'text-red-600')}>{rp(cell(co, k))}</TableCell>)}
                <TableCell className="pr-4 text-right font-semibold tabular-nums">{rp(cell(co, null))}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter><TableRow className="font-semibold">
            <TableCell className="pl-4">Total</TableCell>
            {keys.map(k => <TableCell key={k} className="text-right tabular-nums">{rp(cell(null, k))}</TableCell>)}
            <TableCell className="pr-4 text-right tabular-nums">{rp(cell(null, null))}</TableCell>
          </TableRow></TableFooter>
        </Table>
      </Card>
      <ReportTable cols={cols} groups={groups} search="Cari pelanggan, dokumen, HL/WS/KT…" empty="Tidak ada piutang terbuka." />
    </OwnerLayout>
  )
}
