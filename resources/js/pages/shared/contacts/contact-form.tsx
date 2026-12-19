import { useForm } from '@/lib/use-form'
import { Loader2 } from 'lucide-react'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export type ContactRow = { id: number; code: string; name: string; phone: string | null; note: string | null; roles: string[]; active: boolean }

/** Add or edit a contact in a dialog; also the supplier quick-add of the purchase form, which stays on its page meanwhile. */
export function ContactForm({ contact, roles, presetRoles = [], onClose, onSaved }: {
  contact: ContactRow | null
  roles: Record<string, string>
  presetRoles?: string[]
  onClose: () => void
  onSaved?: (code: string) => void
}) {
  const form = useForm({ code: contact?.code ?? '', name: contact?.name ?? '', phone: contact?.phone ?? '', note: contact?.note ?? '', roles: contact?.roles ?? presetRoles, active: contact?.active ?? true })
  const errors = form.errors as Record<string, string | undefined>
  const toggle = (role: string, on: boolean) => form.setData('roles', on ? [...form.data.roles, role] : form.data.roles.filter(r => r !== role))
  const submit = () => {
    const done = { preserveState: true, preserveScroll: true, onSuccess: () => (onSaved?.(form.data.code.trim()), onClose()) }
    contact ? form.put(route('shared.contacts.update', contact.id), done) : form.post(route('shared.contacts.store'), done)
  }

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{contact ? `Ubah [${contact.code}] ${contact.name}` : 'Tambah kontak'}</DialogTitle>
          <DialogDescription>Satu daftar kontak untuk semua perusahaan; satu kontak bisa punya beberapa peran.</DialogDescription>
        </DialogHeader>
        <form id="contact-form" onSubmit={e => (e.preventDefault(), e.stopPropagation(), submit())} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Kode" required error={errors.code}>
            <Input autoFocus value={form.data.code} placeholder="S-12" onChange={e => form.setData('code', e.target.value)} />
          </Field>
          <Field label="Nama" required error={errors.name}>
            <Input value={form.data.name} onChange={e => form.setData('name', e.target.value)} />
          </Field>
          <Field label="Telepon" error={errors.phone}>
            <Input type="tel" value={form.data.phone} onChange={e => form.setData('phone', e.target.value)} />
          </Field>
          <Field label="Catatan" error={errors.note}>
            <Input value={form.data.note} onChange={e => form.setData('note', e.target.value)} />
          </Field>
          <Field label="Peran" required error={errors.roles ?? errors['roles.0']} className="sm:col-span-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Object.entries(roles).map(([role, label]) => (
                <Label key={role} className="font-normal">
                  <Checkbox checked={form.data.roles.includes(role)} onCheckedChange={on => toggle(role, on)} /> {label}
                </Label>
              ))}
            </div>
          </Field>
          {contact && (
            <Label className="font-normal sm:col-span-2">
              <Checkbox checked={form.data.active} onCheckedChange={on => form.setData('active', on)} /> Aktif
              <span className="text-xs text-muted-foreground">· matikan untuk yang sudah keluar: hilang dari pilihan dan papan, tetap ada di dokumen lama</span>
            </Label>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="contact-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
