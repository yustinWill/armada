import { Link } from '@inertiajs/react'
import { ArrowLeft, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PAYMENT_TONE } from './index'
import { useCan } from '@/lib/can'

type Purchase = {
  id: number; number: string; date: string; supplier: string; supplierInvoice: string | null; payment: string; credit: boolean
  dueOn: string | null; overdue: boolean; note: string | null; total: number; paid: number; lark: boolean
  lines: { id: number; itemId: number; item: string; unit: string; qty: number; price: number; amount: number; packSize: number; packUnit: string | null }[]
}

export default function ShowPurchase({ purchase: p }: { purchase: Purchase }) {
  const can = useCan()
  return (
    <AppLayout title={p.number} active="Persediaan" facts={[['Tanggal', p.date], ['Supplier', p.supplier], ['Nota supplier', p.supplierInvoice ?? '–'], ['Pembayaran', p.credit ? <>kredit{p.dueOn && <span className={p.overdue ? 'text-red-600' : 'text-muted-foreground'}> · jatuh tempo {p.dueOn}</span>}</> : p.payment]]}
      actions={<>
        <Button variant="ghost" render={<Link href={route('shared.purchases.index')} />}><ArrowLeft /> Pembelian</Button>
        {can('entry') && !p.lark && <Button variant="outline" render={<Link href={route('shared.purchases.edit', p.id)} />}><Pencil /> Ubah</Button>}
      </>}>
      <Card size="sm" className="mb-5">
        <CardContent className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div><div className="text-xs text-muted-foreground">Tanggal</div><div>{p.date}</div></div>
          <div className="sm:col-span-2"><div className="text-xs text-muted-foreground">Pemasok</div><div className="font-medium">{p.supplier}</div></div>
          <div><div className="text-xs text-muted-foreground">Faktur pemasok</div><div>{p.supplierInvoice ?? '–'}</div></div>
          <div>
            <div className="text-xs text-muted-foreground">Pembayaran</div>
            <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', PAYMENT_TONE[p.credit ? 'credit' : 'cash'])}>{p.payment}</span>
          </div>
          <div><div className="text-xs text-muted-foreground">Jatuh tempo</div><div className={cn(p.overdue && 'font-medium text-destructive')}>{p.dueOn ?? '–'}</div></div>
          {p.credit && <div><div className="text-xs text-muted-foreground">Sudah dibayar</div><div className="tabular-nums">{rp(p.paid)}</div></div>}
          {p.note && <div className="sm:col-span-3 lg:col-span-6"><div className="text-xs text-muted-foreground">Catatan</div><div>{p.note}</div></div>}
        </CardContent>
      </Card>

      <Card className="gap-0 overflow-hidden py-0">
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Barang</TableHead><TableHead className="text-right">Qty</TableHead>
            <TableHead className="text-right">Harga beli</TableHead><TableHead className="pr-4 text-right">Jumlah</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {p.lines.map(l => (
              <TableRow key={l.id}>
                <TableCell className="pl-4"><Link href={route('shared.items.show', l.itemId)} className="underline-offset-2 hover:underline">{l.item}</Link></TableCell>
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
