import { useForm } from '@/lib/use-form'
import { Loader2 } from 'lucide-react'
import { Field } from '@/components/field'
import { Pick } from '@/components/pick'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { today } from '@/lib/format'
import type { Option } from '@/types'

/** A customer's tarif from a date (Rate): what each trip from that date is billed at. */
export type Rate = { id: number; customer_id: number; validFrom: string; validFromLabel: string; rate_ton_km: number; weight_basis: string; basisLabel: string; shrink_tolerance_pct: number }

/** Add or change a tarif; on a customer's page the customer is fixed (customerId), on the list it is picked. */
export function RateForm({ rate: r, bases, customers, customerId, onClose }: { rate: Rate | null; bases: Option[]; customers?: Option[]; customerId?: number; onClose: () => void }) {
  const form = useForm({
    customer_id: r?.customer_id ?? customerId ?? null as number | null, valid_from: r?.validFrom ?? today(), rate_ton_km: String(r?.rate_ton_km ?? ''),
    weight_basis: r?.weight_basis ?? 'destination', shrink_tolerance_pct: String(r ? r.shrink_tolerance_pct * 100 : 0.5),
  })
  const d = form.data
  const submit = (e: React.FormEvent) => (e.preventDefault(), r ? form.put(route('hauling.rates.update', r.id), { onSuccess: onClose }) : form.post(route('hauling.rates.store'), { onSuccess: onClose }))
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>{r ? 'Ubah tarif' : 'Tambah tarif'}</DialogTitle><DialogDescription>Tarif baru mulai berlaku pada tanggalnya; tarif lama tetap untuk tanggal sebelumnya.</DialogDescription></DialogHeader>
        <form id="rate-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {customers && <Field label="Pelanggan" required error={form.errors.customer_id}><Pick options={customers} value={d.customer_id} onChange={v => form.setData('customer_id', v as number | null)} /></Field>}
          <Field label="Berlaku mulai" required error={form.errors.valid_from}><Input type="date" value={d.valid_from} onChange={e => form.setData('valid_from', e.target.value)} /></Field>
          <Field label="Tarif (Rp per ton-km)" required error={form.errors.rate_ton_km}><Input type="number" value={d.rate_ton_km} onChange={e => form.setData('rate_ton_km', e.target.value)} /></Field>
          <Field label="Berat yang ditagih" required error={form.errors.weight_basis}>
            <Select items={bases} value={d.weight_basis} onValueChange={v => form.setData('weight_basis', String(v))}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{bases.map(b => <SelectItem key={b.value} value={String(b.value)}>{b.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Toleransi susut (%)" required error={form.errors.shrink_tolerance_pct}><Input type="number" step="0.01" value={d.shrink_tolerance_pct} onChange={e => form.setData('shrink_tolerance_pct', e.target.value)} /></Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="rate-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
