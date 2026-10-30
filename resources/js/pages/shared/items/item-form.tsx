import { useForm } from '@inertiajs/react'
import { Loader2 } from 'lucide-react'
import { Field } from '@/components/field'
import { Pick } from '@/components/pick'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export type ItemRow = {
  id: number; code: string; name: string; label: string; kind: string; unit: string
  buyPrice: number; sellPrice: number; minStock: number; onHand: number; stockValue: number; avg: number; serviceItemId: number | null
}

/** Add or edit an item in a dialog (the list and the stock card). The buy price is the HPP until the first purchase. */
export type ItemOptions = { kinds: Record<string, string>; defaultKind: string; services: { value: number; label: string; price: number }[] }

const NONE = { value: 0, label: '– Tanpa jasa pasang –' }

export function ItemForm({ item, options: { kinds, defaultKind, services }, onClose }: { item: ItemRow | null; options: ItemOptions; onClose: () => void }) {
  const form = useForm({
    code: item?.code ?? '', name: item?.name ?? '', kind: item?.kind ?? defaultKind, unit: item?.unit ?? 'pcs',
    buy_price: item?.buyPrice ?? 0 as number | string, sell_price: item?.sellPrice ?? 0 as number | string, min_stock: item?.minStock ?? 0 as number | string,
    service_item_id: item?.serviceItemId ?? null as number | null,
  })
  const service = form.data.kind === 'service'
  const submit = () => {
    const done = { preserveScroll: true, onSuccess: onClose }
    item ? form.put(route('shared.items.update', item.id), done) : form.post(route('shared.items.store'), done)
  }

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? `Ubah ${item.label}` : 'Tambah barang'}</DialogTitle>
          <DialogDescription>Jasa tidak punya stok. Harga beli dipakai sebagai HPP sampai ada pembelian.</DialogDescription>
        </DialogHeader>
        <form id="item-form" onSubmit={e => (e.preventDefault(), submit())} className="grid gap-4 sm:grid-cols-4">
          <Field label="Kode" required error={form.errors.code}>
            <Input autoFocus value={form.data.code} onChange={e => form.setData('code', e.target.value)} />
          </Field>
          <Field label="Nama" required error={form.errors.name} className="sm:col-span-3">
            <Input value={form.data.name} onChange={e => form.setData('name', e.target.value)} />
          </Field>
          <Field label="Jenis" required error={form.errors.kind} className="sm:col-span-2">
            <Select items={Object.entries(kinds).map(([value, label]) => ({ value, label }))} value={form.data.kind} onValueChange={v => form.setData('kind', String(v))}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(kinds).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Satuan" required error={form.errors.unit}>
            <Input value={form.data.unit} onChange={e => form.setData('unit', e.target.value)} />
          </Field>
          <Field label="Stok minimum" error={form.errors.min_stock}>
            <Input type="number" step="any" min={0} disabled={service} value={form.data.min_stock} onChange={e => form.setData('min_stock', e.target.value)} />
          </Field>
          <Field label="Harga beli (Rp)" error={form.errors.buy_price} className="sm:col-span-2">
            <Input type="number" step="any" min={0} disabled={service} value={form.data.buy_price} onChange={e => form.setData('buy_price', e.target.value)} />
          </Field>
          <Field label={service ? 'Fee (Rp)' : 'Harga jual (Rp)'} error={form.errors.sell_price} className="sm:col-span-2">
            <Input type="number" step="any" min={0} value={form.data.sell_price} onChange={e => form.setData('sell_price', e.target.value)} />
          </Field>
          {!service && services.length > 0 && (
            <Field label="Jasa pasang (opsional)" error={form.errors.service_item_id} className="sm:col-span-4"
              hint="Saat barang ini dipakai di work order, jasa ini ikut ditambahkan dengan fee-nya; bisa diubah atau dihapus per WO.">
              <Pick options={[NONE, ...services.map(s => ({ value: s.value, label: `${s.label} · Rp ${s.price.toLocaleString('id-ID')}` }))]}
                value={form.data.service_item_id ?? 0} onChange={v => form.setData('service_item_id', v ? Number(v) : null)} />
            </Field>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="item-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
