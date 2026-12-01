import { Link } from '@inertiajs/react'
import { ArrowLeft, Ban } from 'lucide-react'
import { useState } from 'react'
import { Ref } from '@/components/ref'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { num, rp, stamp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { statusClass, VoidDialog, type SaleRow } from '../parts'
import { useCan } from '@/lib/can'

type Line = { id: number; item: string; itemId: number; qty: number; price: number; amount: number; cost?: number; hpp?: number }
type Props = { sale: SaleRow & { margin?: number; createdAt: string; buyerCode: string | null; settled: boolean; lines: Line[] } }

export default function Sale({ sale: s }: Props) {
  const can = useCan()
  const costs = s.hpp !== undefined
  const [voiding, setVoiding] = useState(false)
  const facts: [string, React.ReactNode][] = [
    ['Tanggal', s.dateLabel],
    ['Pembeli', s.buyerCode ? <Ref href={route('shared.contacts.index', { q: s.buyerCode })}>{s.buyer}</Ref> : 'Umum'],
    ['Pembayaran', <span className={statusClass(s.payment)}>{s.status}</span>],
    ['Dicatat', stamp(s.createdAt)],
    ['Total', <b className="text-lg">{rp(s.total)}</b>],
    ...(costs ? [
      ['HPP', rp(s.hpp ?? 0)],
      ['Laba kotor', <span className={cn((s.margin ?? 0) < 0 && 'text-destructive')}>{rp(s.margin ?? 0)}</span>],
    ] as [string, React.ReactNode][] : []),
  ]

  return (
    <AppLayout
      title={`Penjualan ${s.number}`}
      active="Harian"
      facts={facts}
      actions={<>
        <Button variant="ghost" render={<Link href={route('kantin.sales.index')} />}><ArrowLeft /> Penjualan</Button>
        {can('approve') && !s.settled && <Button variant="outline" className="text-destructive" onClick={() => setVoiding(true)}><Ban /> Batalkan</Button>}
      </>}
    >

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4"><CardTitle>Barang</CardTitle></CardHeader>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Barang</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Harga</TableHead>
            <TableHead className={cn('text-right', !costs && 'pr-4')}>Jumlah</TableHead>{costs && <><TableHead className="text-right">HPP / unit</TableHead><TableHead className="pr-4 text-right">HPP</TableHead></>}
          </TableRow></TableHeader>
          <TableBody>
            {s.lines.map(l => (
              <TableRow key={l.id}>
                <TableCell className="pl-4"><Ref href={costs ? route('shared.items.show', l.itemId) : null}>{l.item}</Ref></TableCell>
                <TableCell className="text-right tabular-nums">{num(l.qty, 2)}</TableCell>
                <TableCell className="text-right tabular-nums">{rp(l.price)}</TableCell>
                <TableCell className={cn('text-right tabular-nums', !costs && 'pr-4')}>{rp(l.amount)}</TableCell>
                {costs && <>
                  <TableCell className={cn('text-right tabular-nums', (l.cost ?? 0) > l.price && 'font-semibold text-destructive')}>{rp(l.cost ?? 0)}</TableCell>
                  <TableCell className="pr-4 text-right tabular-nums">{rp(l.hpp ?? 0)}</TableCell>
                </>}
              </TableRow>
            ))}
          </TableBody>
          <TableFooter><TableRow>
            <TableCell colSpan={3} className="pl-4">Total</TableCell>
            <TableCell className={cn('text-right tabular-nums', !costs && 'pr-4')}>{rp(s.total)}</TableCell>
            {costs && <><TableCell /><TableCell className="pr-4 text-right tabular-nums">{rp(s.hpp ?? 0)}</TableCell></>}
          </TableRow></TableFooter>
        </Table>
      </Card>
      <VoidDialog sale={voiding ? s : null} toList onClose={() => setVoiding(false)} />
    </AppLayout>
  )
}
