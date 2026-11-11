import { useState } from 'react'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Option } from '@/types'
import { OwnerLayout } from './parts'

type Line = [string, number]
type Pnl = { pendapatan: Line[]; hpp: Line[]; beban: Line[] } | null
type Props = {
  columns: Option[]
  perCompany: { code: string; name: string; pnl: Record<string, Pnl> }[]
  intercompany: Record<string, number>
}

const total = (lines: Line[]) => lines.reduce((s, l) => s + l[1], 0)
const SHORT: Record<string, string> = { HL: 'Hauling', WS: 'Bengkel', KT: 'Kantin' }

/** Combined: each company's subtotals as lines, the workshop's sales to hauling taken out of both revenue and cost. */
function combined(perCompany: Props['perCompany'], code: string, ic: number): Pnl {
  const of = (key: 'pendapatan' | 'hpp' | 'beban') => perCompany.map(c => [SHORT[c.code], total(c.pnl[code]?.[key] ?? [])] as Line)
  const elim: Line[] = [['Eliminasi bengkel → hauling', -ic]]
  return { pendapatan: [...of('pendapatan'), ...elim], hpp: [...of('hpp'), ...elim], beban: of('beban') }
}

function Statement({ columns, get }: { columns: Option[]; get: (code: string) => Pnl }) {
  const codes = columns.map(c => String(c.value))
  const pnls = codes.map(get)
  const shape = pnls.find(Boolean)
  if (!shape) return <p className="text-muted-foreground">Belum ada data.</p>
  // rows by name, not position: a line can exist in one period only (a cost type, posted salaries); "Gaji karyawan (…)" is one row
  const name = (label: string) => label.replace(/ \(.*$/, '')
  const lines = (key: 'pendapatan' | 'hpp' | 'beban') => {
    const seen = new Map<string, string>()
    pnls.forEach(p => p?.[key].forEach(([label]) => { const n = name(label); seen.set(n, seen.has(n) && seen.get(n) !== label ? n : label) }))
    return [...seen]
  }
  const at = (p: Pnl, key: 'pendapatan' | 'hpp' | 'beban', n: string) => (p?.[key] ?? []).filter(l => name(l[0]) === n).reduce((s, l) => s + l[1], 0)
  const sub = (p: Pnl, key: 'pendapatan' | 'hpp' | 'beban') => (p ? total(p[key]) : 0)
  const gross = (p: Pnl) => sub(p, 'pendapatan') - sub(p, 'hpp')
  const net = (p: Pnl) => gross(p) - sub(p, 'beban')
  const row = (label: string, values: number[], kind: 'line' | 'sub' | 'result' = 'line') => (
    <TableRow key={label} className={cn(kind === 'sub' && 'font-semibold', kind === 'result' && 'bg-muted/40 font-semibold')}>
      <TableCell className={cn(kind === 'line' ? 'pl-8' : 'pl-4')}>{label}</TableCell>
      {[...values, values.reduce((s, v) => s + v, 0)].map((v, i) => (
        <TableCell key={i} className={cn('text-right tabular-nums', i === values.length && 'pr-4 font-semibold', v < 0 && kind !== 'line' && 'text-red-600')}>{rp(v)}</TableCell>
      ))}
    </TableRow>
  )
  const section = (title: string, key: 'pendapatan' | 'hpp' | 'beban') => lines(key).length ? [
    <TableRow key={title}><TableCell colSpan={codes.length + 2} className="pt-4 pl-4 text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</TableCell></TableRow>,
    ...lines(key).map(([n, label]) => row(label, pnls.map(p => at(p, key, n)))),
    row(`Total ${title.toLowerCase()}`, pnls.map(p => sub(p, key)), 'sub'),
  ] : []

  return (
    <Card className="gap-0 py-0">
      <Table>
        <TableHeader className="bg-muted/50"><TableRow>
          <TableHead className="pl-4">Akun</TableHead>
          {columns.map(c => <TableHead key={c.value} className="text-right">{c.label.split(' · ')[0]}</TableHead>)}
          <TableHead className="pr-4 text-right">Total</TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {section('Pendapatan', 'pendapatan')}
          {section('Harga pokok', 'hpp')}
          {row('Laba kotor', pnls.map(gross), 'result')}
          {section('Beban', 'beban')}
          {row('Laba bersih', pnls.map(net), 'result')}
        </TableBody>
      </Table>
    </Card>
  )
}

export default function OwnerProfit({ columns, perCompany, intercompany }: Props) {
  const [tab, setTab] = useState('ALL')
  const company = perCompany.find(c => c.code === tab)

  return (
    <OwnerLayout title="Laba Rugi" active="Ikhtisar" withPeriod={false}
      description="Per periode. Hauling dari laba per truk (truk mitra: labanya keluar sebagai bagian mitra). Bengkel dan kantin: penjualan − HPP rata-rata bergerak, lalu beban komisi, Biaya Operasional dan gaji. Gabungan menghapus tagihan bengkel ke hauling dari pendapatan dan biaya; labanya tidak berubah.">
      <Tabs value={tab} onValueChange={v => setTab(String(v))}>
        <TabsList className="no-scrollbar max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="ALL">Gabungan</TabsTrigger>
          {perCompany.map(c => <TabsTrigger key={c.code} value={c.code}>{c.name}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      <Statement key={tab} columns={columns} get={code => (company ? company.pnl[code] : combined(perCompany, code, intercompany[code] ?? 0))} />
    </OwnerLayout>
  )
}
