import { Link, router } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { Banknote, ChevronDown, ChevronRight, Loader2, Search } from 'lucide-react'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Field } from '@/components/field'
import { PaymentList, type Payment } from '@/components/payment-list'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AppLayout from '@/layouts/app-layout'
import { rp, today } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useCan } from '@/lib/can'
import { AGE_LEGEND, LegendHead } from '@/components/status-legend'

type Invoice = {
  id: number; number: string; billTo: string; vehicle: string; date: string; dueOn: string; total: number; paid: number; left: number
  age: string; late: boolean; receipts: Payment[]
}
type Aging = Record<string, number | string> & { contact: string; potong: number; total: number }
type Props = {
  aging: Aging[]
  buckets: Record<string, string>
  groups: { key: number; billTo: string; rows: Invoice[]; total: number; paid: number; left: number }[]
  filters: { tab: string; q: string }
  creditDays: number
  hauling: string
}

const money = (v: number) => (v ? rp(v) : '–')

export default function Receivables({ aging, buckets, groups, filters, creditDays, hauling }: Props) {
  const can = useCan()
  const [closed, setClosed] = useState<Record<number, boolean>>({})
  const [receiving, setReceiving] = useState<Invoice | null>(null)
  const [q, setQ] = useState(filters.q)
  const first = useRef(true)
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, ...params }, { preserveState: true, preserveScroll: true, replace: true })
  useEffect(() => {
    if (first.current) return void (first.current = false)
    const t = setTimeout(() => reload({ q: q || undefined }), 300)
    return () => clearTimeout(t)
  }, [q])
  const cols = [...Object.keys(buckets), 'potong', 'total']
  const sum = (k: string) => aging.reduce((s, r) => s + Number(r[k]), 0)

  return (
    <AppLayout title="Piutang" active="Periode" description={`Kredit = ${creditDays} hari dari tanggal keluar, kecuali diisi lain di WO. Potong ditutup di slip / settlement berikut.`}>
      <Card className="gap-0 overflow-hidden pb-0">
        <CardHeader className="pb-4">
          <CardTitle>Umur piutang per pelanggan</CardTitle>
          <CardDescription>Dihitung dari jatuh tempo per hari ini. {hauling} = antar-perusahaan.</CardDescription>
        </CardHeader>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-6">Pelanggan</TableHead>
            {Object.values(buckets).map(b => <TableHead key={b} className="text-right">{b}</TableHead>)}
            <TableHead className="text-right">Potong</TableHead><TableHead className="pr-6 text-right">Total</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {aging.length === 0 && <TableRow><TableCell colSpan={cols.length + 1} className="py-8 text-center text-muted-foreground">Tidak ada piutang terbuka.</TableCell></TableRow>}
            {aging.map(r => (
              <TableRow key={r.contact}>
                <TableCell className="pl-6">{r.contact}</TableCell>
                {cols.map(k => <TableCell key={k} className={cn('text-right tabular-nums last:pr-6', k === 'total' && 'font-semibold', ['d60', 'd90', 'older'].includes(k) && Number(r[k]) > 0 && 'text-red-600')}>{money(Number(r[k]))}</TableCell>)}
              </TableRow>
            ))}
          </TableBody>
          {aging.length > 0 && (
            <TableFooter><TableRow>
              <TableCell className="pl-6">Total</TableCell>
              {cols.map(k => <TableCell key={k} className="text-right tabular-nums last:pr-6">{money(sum(k))}</TableCell>)}
            </TableRow></TableFooter>
          )}
        </Table>
      </Card>

      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
          <Tabs value={filters.tab} onValueChange={v => reload({ tab: String(v) })}>
            <TabsList>
              <TabsTrigger value="open">Belum lunas</TabsTrigger>
              <TabsTrigger value="paid">Lunas</TabsTrigger>
              <TabsTrigger value="all">Semua</TabsTrigger>
            </TabsList>
          </Tabs>
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari WO, kendaraan, pelanggan…" className="w-64 pl-8" />
          </div>
        </div>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">WO</TableHead><TableHead>Kendaraan</TableHead><TableHead>Tanggal</TableHead><TableHead>Jatuh tempo</TableHead>
            <TableHead className="text-right">Total</TableHead><TableHead className="text-right">Dibayar</TableHead><TableHead className="text-right">Sisa</TableHead>
            <TableHead><LegendHead label="Umur" items={AGE_LEGEND} /></TableHead><TableHead className="pr-4" />
          </TableRow></TableHeader>
          <TableBody>
            {groups.length === 0 && <TableRow><TableCell colSpan={9} className="py-10 text-center text-muted-foreground">Tidak ada faktur kredit.</TableCell></TableRow>}
            {groups.map(g => (
              <Fragment key={g.key}>
                <TableRow className="cursor-pointer bg-muted/30 hover:bg-muted/60" onClick={() => setClosed(c => ({ ...c, [g.key]: !c[g.key] }))}>
                  <TableCell colSpan={4} className="pl-4 font-semibold">
                    <span className="inline-flex items-center gap-1">{closed[g.key] ? <ChevronRight className="size-4" /> : <ChevronDown className="size-4" />}{g.billTo}</span>
                    <span className="ml-2 text-xs font-normal text-muted-foreground">{g.rows.length} faktur</span>
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{rp(g.total)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{money(g.paid)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{rp(g.left)}</TableCell>
                  <TableCell colSpan={2} />
                </TableRow>
                {!closed[g.key] && g.rows.map(r => (
                  <TableRow key={r.id}>
                    <TableCell className="pl-9"><Link href={route('workshop.work-orders.show', r.id)} className="font-mono text-xs text-primary hover:underline">{r.number}</Link></TableCell>
                    <TableCell>{r.vehicle}</TableCell>
                    <TableCell>{r.date}</TableCell>
                    <TableCell>{r.dueOn}</TableCell>
                    <TableCell className="text-right tabular-nums">{rp(r.total)}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(r.paid)}{r.receipts.length > 1 && <div className="text-xs text-muted-foreground">{r.receipts.length}× cicilan</div>}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{rp(r.left)}</TableCell>
                    <TableCell>
                      <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', r.left <= 0 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : r.late ? 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300' : 'bg-muted text-muted-foreground')}>{r.age}</span>
                    </TableCell>
                    <TableCell className="pr-4 text-right">{can('payments') && (r.left > 0 || r.receipts.length > 0) && <Button size="sm" variant="outline" onClick={() => setReceiving(r)}><Banknote /> {r.left > 0 ? 'Catat bayar' : 'Pembayaran'}</Button>}</TableCell>
                  </TableRow>
                ))}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </Card>

      {receiving && <ReceiveForm invoice={receiving} onClose={() => setReceiving(null)} />}
    </AppLayout>
  )
}

function ReceiveForm({ invoice: r, onClose }: { invoice: Invoice; onClose: () => void }) {
  const form = useForm({ date: today(), amount: String(r.left), note: '' })

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{r.left > 0 ? 'Terima pembayaran' : 'Pembayaran'} · {r.number}</DialogTitle>
          <DialogDescription>{r.billTo} · {r.vehicle} · sisa {rp(r.left)}</DialogDescription>
        </DialogHeader>
        <PaymentList items={r.receipts} what={r.number} destroy={id => route('workshop.receivables.receipts.destroy', { workOrder: r.id, receipt: id })} onDone={onClose} />
        {r.left > 0 && <form id="receive-form" onSubmit={e => (e.preventDefault(), form.post(route('workshop.receivables.receive', r.id), { preserveScroll: true, onSuccess: onClose }))}
          className="grid gap-4 sm:grid-cols-2">
          <Field label="Tanggal" required error={form.errors.date}><Input type="date" value={form.data.date} onChange={e => form.setData('date', e.target.value)} /></Field>
          <Field label="Jumlah (Rp)" required error={form.errors.amount}><Input type="number" inputMode="numeric" autoFocus value={form.data.amount} onChange={e => form.setData('amount', e.target.value)} /></Field>
          <Field label="Catatan" error={form.errors.note} className="sm:col-span-2"><Input value={form.data.note} placeholder="Mis. transfer BCA" onChange={e => form.setData('note', e.target.value)} /></Field>
        </form>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{r.left > 0 ? 'Batal' : 'Tutup'}</Button>
          {r.left > 0 && <Button type="submit" form="receive-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan pembayaran</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
