import { Link } from '@inertiajs/react'
import { ArrowLeft, Pencil } from 'lucide-react'
import { Ref } from '@/components/ref'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import { PAYMENT_TONE } from './index'
import { useCan } from '@/lib/can'

type Purchase = {
  id: number; number: string; date: string; supplier: string; supplierCode: string; supplierInvoice: string | null; payment: string; credit: boolean
  dueOn: string | null; overdue: boolean; note: string | null; total: number; paid: number; lark: boolean
  lines: { id: number; itemId: number; item: string; unit: string; qty: number; price: number; amount: number; packSize: number; packUnit: string | null }[]
}

export default function ShowPurchase({ purchase: p }: { purchase: Purchase }) {
  const can = useCan()
  return (
    <AppLayout title={p.number} active="Persediaan"
      facts={[
        ['Tanggal', p.date],
        ['Pemasok', <Ref href={route('shared.contacts.index', { q: p.supplierCode })}>{p.supplier}</Ref>],
        ['Faktur pemasok', p.supplierInvoice ?? '–'],
        ['Pembayaran', <StatusPill style={[p.payment, PAYMENT_TONE[p.credit ? 'credit' : 'cash']]} />],
        ...(p.credit ? [
          ['Jatuh tempo', <span className={p.overdue ? 'text-destructive' : undefined}>{p.dueOn ?? '–'}</span>],
          ['Sudah dibayar', <Ref href={can('payments') ? route('shared.payables.index', { q: p.number, tab: 'all' }) : null}>{rp(p.paid)}</Ref>],
        ] as [string, React.ReactNode][] : []),
        ['Catatan', p.note],
      ]}
      actions={<>
        <Button variant="ghost" render={<Link href={route('shared.purchases.index')} />}><ArrowLeft /> Pembelian</Button>
        {can('entry') && !p.lark && <Button variant="outline" render={<Link href={route('shared.purchases.edit', p.id)} />}><Pencil /> Ubah</Button>}
      </>}>
      <Card className="gap-0 overflow-hidden py-0">
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Barang</TableHead><TableHead className="text-right">Qty</TableHead>
            <TableHead className="text-right">Harga beli</TableHead><TableHead className="pr-4 text-right">Jumlah</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {p.lines.map(l => (
              <TableRow key={l.id}>
                <TableCell className="pl-4"><Ref href={route('shared.items.show', l.itemId)}>{l.item}</Ref></TableCell>
                <TableCell className="text-right tabular-nums">
                  {num(l.qty, 2)} <span className="text-xs text-muted-foreground">{l.packUnit ?? l.unit}</span>
                  {l.packUnit && <div className="text-xs text-muted-foreground">= {num(l.qty * l.packSize, 2)} {l.unit}</div>}
                </TableCell>
                <TableCell className="text-right tabular-nums">{rp(l.price)}</TableCell>
                <TableCell className="pr-4 text-right tabular-nums">{rp(l.amount)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter><TableRow>
            <TableCell colSpan={3} className="pl-4">Total</TableCell><TableCell className="pr-4 text-right font-semibold tabular-nums">{rp(p.total)}</TableCell>
          </TableRow></TableFooter>
        </Table>
      </Card>
    </AppLayout>
  )
}
