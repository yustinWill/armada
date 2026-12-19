import { router } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { Loader2, Plus, Printer, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Confirm } from '@/components/confirm'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { CustomerLink, RouteLink } from '../links'
import { num, rp, today } from '@/lib/format'
import type { Option } from '@/types'
import { Figures } from '../period-tools'
import { printAs } from '@/lib/print'

type Props = {
  invoice: { id: number; number: string; date: string; customer: string; customerId: number; customerLabel: string; period: string | null; amount: number; paid: number; balance: number; due: string; overdue: boolean; status: string }
  byRoute: { route: string; routeId: number; km: number; trips: number; tonnes: number; rate: number; amount: number }[]
  payments: { id: number; date: string; method: string; amount: number; note: string | null }[]
  methods: Option[]
}

export default function InvoiceShow({ invoice: i, byRoute, payments, methods }: Props) {
  const can = useCan()
  const [paying, setPaying] = useState(false)
  const [removing, setRemoving] = useState<Props['payments'][number] | null>(null)
  return (
    <AppLayout title={`Tagihan ${i.customer}`} active="Periode" facts={[['No.', i.number], ['Pelanggan', <CustomerLink id={i.customerId} name={i.customer} />], ['Tanggal', i.date], ['Jatuh tempo', <span className={i.overdue ? 'text-red-600' : undefined}>{i.due}</span>], ['Periode', i.period]]}
      actions={<>
        <Button variant="outline" onClick={() => printAs('Tagihan Pelanggan', i.number, i.customer)}><Printer /> Cetak</Button>
        {can('payments') && i.balance > 0 && <Button onClick={() => setPaying(true)}><Plus /> Catat pembayaran</Button>}
      </>}>
      <Figures items={[
        { label: 'Tagihan', value: rp(i.amount) },
        { label: 'Dibayar', value: rp(i.paid) },
        { label: 'Sisa', value: rp(i.balance), strong: true, tone: i.balance > 0 ? 'bad' : 'good' },
        { label: 'Status', value: i.status, tone: i.overdue ? 'bad' : undefined },
      ]} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader><CardTitle>Rincian per rute</CardTitle></CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader><TableRow><TableHead className="pl-6">Rute</TableHead><TableHead className="text-right">Km</TableHead><TableHead className="text-right">Ritase</TableHead><TableHead className="text-right">Ton ditagih</TableHead><TableHead className="text-right">Rp/ton-km</TableHead><TableHead className="pr-6 text-right">Jumlah</TableHead></TableRow></TableHeader>
              <TableBody>{byRoute.map(r => (
                <TableRow key={r.route}><TableCell className="pl-6 font-medium"><RouteLink id={r.routeId} code={r.route} /></TableCell><TableCell className="text-right">{num(r.km)}</TableCell><TableCell className="text-right">{r.trips}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(r.tonnes, 2)}</TableCell><TableCell className="text-right tabular-nums">{rp(r.rate)}</TableCell><TableCell className="pr-6 text-right tabular-nums">{rp(r.amount)}</TableCell></TableRow>
              ))}</TableBody>
              <TableFooter><TableRow><TableCell className="pl-6" colSpan={5}>Total</TableCell><TableCell className="pr-6 text-right">{rp(i.amount)}</TableCell></TableRow></TableFooter>
            </Table>
          </CardContent>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader><CardTitle>Pembayaran</CardTitle>{can('payments') && i.balance > 0 && <CardAction><Button variant="ghost" size="sm" onClick={() => setPaying(true)}><Plus /> Catat</Button></CardAction>}</CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader><TableRow><TableHead className="pl-6">Tanggal</TableHead><TableHead>Cara</TableHead><TableHead className="text-right">Jumlah</TableHead><TableHead className="pr-6" /></TableRow></TableHeader>
              <TableBody>
                {payments.length === 0 && <TableRow><TableCell colSpan={4} className="py-6 text-center text-muted-foreground">Belum ada pembayaran.</TableCell></TableRow>}
                {payments.map(p => (
                  <TableRow key={p.id}>
                    <TableCell className="pl-6">{p.date}<div className="text-xs text-muted-foreground">{p.note}</div></TableCell>
                    <TableCell>{p.method}</TableCell><TableCell className="text-right tabular-nums">{rp(p.amount)}</TableCell>
                    <TableCell className="pr-6 text-right">{can('payments') && <Button size="icon-sm" variant="ghost" className="text-destructive" aria-label="Hapus"
                      onClick={() => setRemoving(p)}><Trash2 /></Button>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
      <Confirm open={!!removing} destructive title={`Hapus pembayaran ${rp(removing?.amount)}?`}
        description={`Pembayaran ${i.number} tanggal ${removing?.date} dihapus, jadi jumlah itu tertagih lagi. Tercatat di Riwayat Perubahan.`}
        confirmLabel="Hapus pembayaran" onCancel={() => setRemoving(null)}
        onConfirm={() => router.delete(route('hauling.invoices.payments.destroy', { invoice: i.id, payment: removing!.id }), { preserveScroll: true, onFinish: () => setRemoving(null) })} />
      {paying && <PaymentForm invoiceId={i.id} balance={i.balance} methods={methods} onClose={() => setPaying(false)} />}
    </AppLayout>
  )
}

function PaymentForm({ invoiceId, balance, methods, onClose }: { invoiceId: number; balance: number; methods: Option[]; onClose: () => void }) {
  const form = useForm({ date: today(), method: 'transfer', amount: String(balance), note: '' })
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Catat pembayaran</DialogTitle>
          <DialogDescription>Sisa tagihan {rp(balance)}. "Potong utang kita" = dibayar dengan utang kita ke pelanggan ini.</DialogDescription>
        </DialogHeader>
        <form id="pay-form" onSubmit={e => (e.preventDefault(), form.post(route('hauling.invoices.pay', invoiceId), { onSuccess: onClose }))} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Tanggal" required error={form.errors.date}><Input type="date" value={form.data.date} onChange={e => form.setData('date', e.target.value)} /></Field>
          <Field label="Cara" required error={form.errors.method}>
            <Select items={methods} value={form.data.method} onValueChange={v => form.setData('method', String(v))}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{methods.map(m => <SelectItem key={m.value} value={String(m.value)}>{m.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Jumlah (Rp)" required error={form.errors.amount}><Input type="number" inputMode="numeric" value={form.data.amount} onChange={e => form.setData('amount', e.target.value)} /></Field>
          <Field label="Catatan" error={form.errors.note}><Input value={form.data.note} onChange={e => form.setData('note', e.target.value)} placeholder="Mis. cicilan ke-2" /></Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="pay-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
