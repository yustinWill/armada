import { Link } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Field } from '@/components/field'
import { Pick } from '@/components/pick'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PHONE_ROW, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { num, rp, today } from '@/lib/format'
import type { Option } from '@/types'
import { ContactForm } from '../contacts/contact-form'

/** pack_size: base units per line unit (1 = bought per base unit, e.g. 24 = per dus of 24); price is per line unit. */
type Line = { item_id: Option['value'] | null; qty: number | string; pack_size: number; price: number | string }
type Data = { date: string; contact_id: number | null; supplier_invoice: string; payment: string; due_on: string; note: string; lines: Line[] }
type Options = {
  suppliers: (Option & { code: string })[]
  items: (Option & { price: number; unit: string; packUnit: string | null; packSize: number | null })[]
  payments: Record<string, string>
  roles: Record<string, string>
}
type Props = { purchase: (Data & { id: number; number: string }) | null; options: Options }

const amount = (l: Line) => Number(l.qty) * Number(l.price)
const blank = (): Line => ({ item_id: null, qty: 1, pack_size: 1, price: 0 })

export default function PurchaseForm({ purchase, options: o }: Props) {
  const form = useForm<Data>(purchase ?? { date: today(), contact_id: null, supplier_invoice: '', payment: 'cash', due_on: '', note: '', lines: [blank()] })
  const d = form.data
  const errors = form.errors as Record<string, string | undefined>
  const [addingSupplier, setAddingSupplier] = useState(false)
  const [newCode, setNewCode] = useState<string | null>(null)

  useEffect(() => { // the quick-added supplier arrives with the reloaded options
    const s = newCode && o.suppliers.find(x => x.code === newCode)
    if (s) (form.setData('contact_id', s.value as number), setNewCode(null))
  }, [o.suppliers, newCode])

  const setLine = (i: number, patch: Partial<Line>) => form.setData('lines', d.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const submit = () => (purchase ? form.put(route('shared.purchases.update', purchase.id)) : form.post(route('shared.purchases.store')))
  const cancelHref = purchase ? route('shared.purchases.show', purchase.id) : route('shared.purchases.index')

  return (
    <AppLayout
      title={purchase ? `Ubah ${purchase.number}` : 'Catat pembelian'}
      active="Persediaan"
      description={purchase ? 'Simpan = barang dan stok masuk diposting ulang pada harga beli baru.' : 'Simpan = stok masuk pada harga beli; HPP rata-rata ikut bergerak.'}
      actions={<>
        <Button variant="outline" render={<Link href={cancelHref} />}>Batal</Button>
        <Button type="submit" form="purchase-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
      </>}
    >
      <form id="purchase-form" onSubmit={e => (e.preventDefault(), submit())} className="grid gap-5">
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Tanggal" required error={errors.date}>
              <Input type="date" value={d.date} onChange={e => form.setData('date', e.target.value)} />
            </Field>
            <Field label="Pemasok" required error={errors.contact_id} className="sm:col-span-2">
              <div className="flex gap-2">
                <div className="flex-1"><Pick options={o.suppliers} value={d.contact_id} onChange={v => form.setData('contact_id', v as number | null)} placeholder="Cari pemasok…" invalid={!!errors.contact_id} /></div>
                <Button type="button" variant="outline" size="icon" aria-label="Tambah pemasok" onClick={() => setAddingSupplier(true)}><Plus /></Button>
              </div>
            </Field>
            <Field label="No. faktur pemasok" error={errors.supplier_invoice}>
              <Input value={d.supplier_invoice} placeholder="Opsional" onChange={e => form.setData('supplier_invoice', e.target.value)} />
            </Field>
            <Field label="Pembayaran" required error={errors.payment}>
              <Select items={Object.entries(o.payments).map(([value, label]) => ({ value, label }))} value={d.payment} onValueChange={v => form.setData('payment', String(v))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(o.payments).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            {d.payment === 'credit' ? (
              <Field label="Jatuh tempo" required error={errors.due_on}>
                <Input type="date" value={d.due_on} min={d.date} onChange={e => form.setData('due_on', e.target.value)} />
              </Field>
            ) : <div className="hidden lg:block" />}
            <Field label="Catatan" error={errors.note} className="sm:col-span-2">
              <Input value={d.note} onChange={e => form.setData('note', e.target.value)} />
            </Field>
          </CardContent>
        </Card>

        <Card className="gap-0 pb-0">
          <CardHeader className="pb-4"><CardTitle>Barang</CardTitle></CardHeader>
          {errors.lines && <p className="px-6 pb-3 text-sm text-destructive">{errors.lines}</p>}
          <Table className="max-md:block">
            <TableHeader className="bg-muted/50 max-md:hidden"><TableRow>
              <TableHead className="w-[45%] pl-6">Barang</TableHead><TableHead className="w-32">Qty</TableHead>
              <TableHead className="w-44">Harga beli</TableHead><TableHead className="text-right">Jumlah</TableHead><TableHead className="pr-6" />
            </TableRow></TableHeader>
            <TableBody className="max-md:block">
              {d.lines.map((l, i) => {
                const item = o.items.find(x => String(x.value) === String(l.item_id))
                const e = (f: string) => errors[`lines.${i}.${f}`]
                return (
                  <TableRow key={i} className={PHONE_ROW}>
                    <TableCell data-label="Barang" className="pl-6 max-md:col-span-2">
                      <Pick options={o.items} value={l.item_id} invalid={!!e('item_id')} placeholder="Cari barang…"
                        onChange={v => {
                          const it = o.items.find(x => x.value === v) // bought per its purchase unit by default, priced from the buy price
                          const size = it?.packUnit && it.packSize ? it.packSize : 1
                          setLine(i, { item_id: v, pack_size: size, price: it ? it.price * size : l.price })
                        }} />
                      {e('item_id') && <p className="mt-1 text-xs text-destructive">{e('item_id')}</p>}
                    </TableCell>
                    <TableCell data-label="Qty">
                      <div className="flex items-center gap-2">
                        <Input type="number" step="any" min={0} value={l.qty} aria-invalid={!!e('qty') || undefined} onChange={x => setLine(i, { qty: x.target.value })} />
                        {item?.packUnit && item.packSize ? (
                          <select aria-label="Satuan" className="h-8 rounded-md border bg-background px-1.5 text-xs" value={l.pack_size}
                            onChange={x => { const size = Number(x.target.value); setLine(i, { pack_size: size, price: Number(l.price) * size / l.pack_size }) }}>
                            <option value={item.packSize}>{item.packUnit}</option>
                            <option value={1}>{item.unit}</option>
                          </select>
                        ) : <span className="text-xs text-muted-foreground">{item?.unit}</span>}
                      </div>
                      {item && l.pack_size > 1 && (
                        <p className="mt-1 text-xs text-muted-foreground">= {num(Number(l.qty) * l.pack_size, 2)} {item.unit} @ {rp(Number(l.price) / l.pack_size)}</p>
                      )}
                      {e('qty') && <p className="mt-1 text-xs text-destructive">{e('qty')}</p>}
                    </TableCell>
                    <TableCell data-label="Harga beli">
                      <Input type="number" step="any" min={0} value={l.price} aria-invalid={!!e('price') || undefined} onChange={x => setLine(i, { price: x.target.value })} />
                      {e('price') && <p className="mt-1 text-xs text-destructive">{e('price')}</p>}
                    </TableCell>
                    <TableCell data-label="Jumlah" className="pt-4 text-right tabular-nums">{rp(amount(l))}</TableCell>
                    <TableCell className="pr-6 text-right max-md:text-right!">
                      <Button type="button" size="icon-sm" variant="ghost" aria-label="Hapus baris" disabled={d.lines.length === 1}
                        onClick={() => form.setData('lines', d.lines.filter((_, j) => j !== i))}><Trash2 /></Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <div className="flex items-center justify-between gap-4 border-t p-3 pl-6">
            <Button type="button" variant="outline" size="sm" onClick={() => form.setData('lines', [...d.lines, blank()])}><Plus /> Tambah barang</Button>
            <div className="pr-3 text-right">
              <div className="text-xs text-muted-foreground">Total</div>
              <div className="text-xl font-semibold tabular-nums">{rp(d.lines.reduce((s, l) => s + amount(l), 0))}</div>
            </div>
          </div>
        </Card>
      </form>

      {addingSupplier && <ContactForm contact={null} roles={o.roles} presetRoles={['supplier']} onClose={() => setAddingSupplier(false)} onSaved={setNewCode} />}
    </AppLayout>
  )
}
