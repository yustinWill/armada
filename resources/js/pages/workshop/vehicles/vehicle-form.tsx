import { useForm } from '@/lib/use-form'
import { Loader2 } from 'lucide-react'
import { Field } from '@/components/field'
import { Pick } from '@/components/pick'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Option } from '@/types'

export type OwnerOptions = { types: Record<string, string>; partners: Option[]; customers: Option[] }
export type VehicleRow = { id: number; code: string; type: string; contactId: number | null; note: string | null }

/** "kt1234xy" -> "KT 1234 XY", as Vehicle::plate does on the server, so one truck never gets two codes. */
export const plate = (code: string) => code.trim().toUpperCase().replace(/^([A-Z]+)\s*(\d)/, '$1 $2').replace(/(\d)\s*([A-Z]+)$/, '$1 $2')

/** Add or edit a vehicle in a dialog; also the quick-add of the work order form, which stays on its page meanwhile. */
export function VehicleForm({ vehicle, options: o, onClose, onSaved }: {
  vehicle: VehicleRow | null
  options: OwnerOptions
  onClose: () => void
  onSaved?: (code: string) => void
}) {
  const form = useForm({ code: vehicle?.code ?? '', type: vehicle?.type ?? 'external', contact_id: vehicle?.contactId ?? null as number | null, note: vehicle?.note ?? '' })
  const internal = form.data.type === 'internal'
  const submit = () => {
    const done = { preserveState: true, preserveScroll: true, onSuccess: () => (onSaved?.(plate(form.data.code)), onClose()) }
    vehicle ? form.put(route('workshop.vehicles.update', vehicle.id), done) : form.post(route('workshop.vehicles.store'), done)
  }

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{vehicle ? `Ubah ${vehicle.code}` : 'Tambah kendaraan'}</DialogTitle>
          <DialogDescription>Internal = truk Hauling kita; WO-nya ditagihkan ke Hauling yang menjalankannya sebagai biaya truk.</DialogDescription>
        </DialogHeader>
        <form id="vehicle-form" onSubmit={e => (e.preventDefault(), e.stopPropagation(), submit())} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Kode / plat" required error={form.errors.code} hint="Diseragamkan: hrn12 = HRN 12">
            <Input autoFocus value={form.data.code} placeholder="KT 1234 XY" onChange={e => form.setData('code', e.target.value)} onBlur={e => form.setData('code', plate(e.target.value))} />
          </Field>
          <Field label="Jenis" required error={form.errors.type}>
            <Select items={Object.entries(o.types).map(([value, label]) => ({ value, label }))} value={form.data.type}
              onValueChange={v => form.setData(d => ({ ...d, type: String(v), contact_id: null }))}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(o.types).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Pemilik" required={!internal} error={form.errors.contact_id} className="sm:col-span-2"
            hint={internal ? 'Isi hanya untuk truk mitra; kosong = truk Hauling kita sendiri.' : undefined}>
            <Pick options={internal ? o.partners : o.customers} value={form.data.contact_id} onChange={v => form.setData('contact_id', v as number | null)}
              placeholder={internal ? 'Hauling kita (truk sendiri)' : 'Cari pelanggan…'} invalid={!!form.errors.contact_id} />
          </Field>
          <Field label="Catatan" error={form.errors.note} className="sm:col-span-2">
            <Input value={form.data.note} onChange={e => form.setData('note', e.target.value)} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="vehicle-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
