import { Link } from '@inertiajs/react'
import { ArrowLeft, Ban } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { statusClass, VoidDialog, type SaleRow } from '../parts'
import { useCan } from '@/lib/can'

type Line = { id: number; item: string; qty: number; price: number; amount: number; cost: number; hpp: number }
type Props = { sale: SaleRow & { margin: number; createdAt: string; settled: boolean; potongBy: string | null; lines: Line[] } }

export default function Sale({ sale: s }: Props) {
  const can = useCan()
  const [voiding, setVoiding] = useState(false)
  const facts: [string, React.ReactNode][] = [
    ['Tanggal', s.dateLabel],
    ['Pembeli', s.buyer ?? 'Umum'],
    ['Pembayaran', <span className={statusClass(s.payment)}>{s.status}</span>],
    ['Dicatat', s.createdAt],
    ...(s.potongBy ? [['Potong gaji oleh', s.potongBy] as [string, React.ReactNode]] : []),
    ['Total', <b className="text-lg">{rp(s.total)}</b>],
    ['HPP', rp(s.hpp)],
    ['Laba kotor', <span className={cn(s.margin < 0 && 'text-destructive')}>{rp(s.margin)}</span>],
  ]

  return (
    <AppLayout
      title={`Penjualan ${s.number}`}
      active="Harian"
      description={<Link href={route('kantin.sales.index')} className="inline-flex items-center gap-1 hover:text-foreground"><ArrowLeft className="size-3.5" /> Penjualan</Link>}
      actions={can('approve') && !s.settled && <Button variant="outline" className="text-destructive" onClick={() => setVoiding(true)}><Ban /> Batalkan</Button>}
    >
      <Card size="sm">
        <CardContent className="grid gap-4 sm:grid-cols-4 lg:grid-cols-8">
          {facts.map(([label, value]) => (
            <div key={label}>
              <div className="text-xs text-muted-foreground">{label}</div>
              <div className="text-sm tabular-nums">{value}</div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4"><CardTitle>Barang</CardTitle></CardHeader>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Barang</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Harga</TableHead>
            <TableHead className="text-right">Jumlah</TableHead><TableHead className="text-right">HPP / unit</TableHead><TableHead className="pr-4 text-right">HPP</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {s.lines.map(l => (
              <TableRow key={l.id}>
                <TableCell className="pl-4">{l.item}</TableCell>
                <TableCell className="text-right tabular-nums">{num(l.qty, 2)}</TableCell>
                <TableCell className="text-right tabular-nums">{rp(l.price)}</TableCell>
                <TableCell className="text-right tabular-nums">{rp(l.amount)}</TableCell>
                <TableCell className={cn('text-right tabular-nums', l.cost > l.price && 'font-semibold text-destructive')}>{rp(l.cost)}</TableCell>
                <TableCell className="pr-4 text-right tabular-nums">{rp(l.hpp)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter><TableRow>
            <TableCell colSpan={3} className="pl-4">Total</TableCell>
            <TableCell className="text-right tabular-nums">{rp(s.total)}</TableCell><TableCell />
            <TableCell className="pr-4 text-right tabular-nums">{rp(s.hpp)}</TableCell>
          </TableRow></TableFooter>
        </Table>
      </Card>
      {s.settled && <p className="text-sm text-muted-foreground">Potong gaji nota ini sudah dinetkan di slip, jadi nota tidak bisa dibatalkan.</p>}
      <VoidDialog sale={voiding ? s : null} toList onClose={() => setVoiding(false)} />
    </AppLayout>
  )
}
