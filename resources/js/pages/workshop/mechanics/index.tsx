import { useForm } from '@inertiajs/react'
import { Loader2, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/data-table'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import AppLayout from '@/layouts/app-layout'
import type { Paginated } from '@/types'
import { useCan } from '@/lib/can'

type Mechanic = { id: number; code: string; name: string; phone: string | null; busy: string | null; active: boolean }
type Props = { mechanics: Paginated<Mechanic>; filters: { q: string; sort: string | null; dir: string | null }; nextCode: string }

export default function Mechanics({ mechanics, filters, nextCode }: Props) {
  const can = useCan()
  const [editing, setEditing] = useState<Mechanic | 'new' | null>(null)
  const columns: Column<Mechanic>[] = [
    { key: 'code', label: 'Kode', sortable: true, render: m => <span className="font-mono text-xs">{m.code}</span> },
    { key: 'name', label: 'Nama', sortable: true, render: m => <span className="font-medium">{m.name}</span> },
    { key: 'phone', label: 'No. HP', render: m => m.phone ?? '–' },
    {
      key: 'busy', label: 'Sekarang',
      render: m => m.busy
        ? <span className="rounded-md bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800 dark:bg-sky-500/15 dark:text-sky-300">Kerja · {m.busy}</span>
        : m.active ? <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">Siap</span>
          : <span className="rounded-md border px-2 py-0.5 text-xs text-muted-foreground">Nonaktif</span>,
    },
  ]

  return (
    <AppLayout title="Mekanik" active="Master" description="Mekanik tidak login; pekerjaannya dicatat lewat work order."
      actions={can('masters') && <Button onClick={() => setEditing('new')}><Plus /> Tambah mekanik</Button>}>
      <DataTable rows={mechanics} columns={columns} filters={filters} searchPlaceholder="Cari kode, nama…"
        actions={m => can('masters') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(m)}><Pencil /></Button>} />
      {editing && <MechanicForm mechanic={editing === 'new' ? null : editing} nextCode={nextCode} onClose={() => setEditing(null)} />}
    </AppLayout>
  )
}

function MechanicForm({ mechanic, nextCode, onClose }: { mechanic: Mechanic | null; nextCode: string; onClose: () => void }) {
  const form = useForm({ code: mechanic?.code ?? nextCode, name: mechanic?.name ?? '', phone: mechanic?.phone ?? '', active: mechanic?.active ?? true })
  const submit = () => (mechanic
    ? form.put(route('workshop.mechanics.update', mechanic.id), { onSuccess: onClose })
    : form.post(route('workshop.mechanics.store'), { onSuccess: onClose }))

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mechanic ? `Ubah ${mechanic.name}` : 'Tambah mekanik'}</DialogTitle>
          <DialogDescription>Kontak dengan peran mekanik; muncul di papan mekanik dan komisi.</DialogDescription>
        </DialogHeader>
        <form id="mechanic-form" onSubmit={e => (e.preventDefault(), submit())} className="grid gap-4 sm:grid-cols-3">
          <Field label="Kode" required error={form.errors.code}><Input value={form.data.code} onChange={e => form.setData('code', e.target.value)} /></Field>
          <Field label="Nama" required error={form.errors.name} className="sm:col-span-2"><Input autoFocus value={form.data.name} onChange={e => form.setData('name', e.target.value)} /></Field>
          <Field label="No. HP" error={form.errors.phone} className="sm:col-span-3"><Input type="tel" value={form.data.phone} onChange={e => form.setData('phone', e.target.value)} /></Field>
          {mechanic && (
            <Label className="font-normal sm:col-span-3">
              <Checkbox checked={form.data.active} onCheckedChange={on => form.setData('active', on)} /> Aktif
              <span className="text-xs text-muted-foreground">· matikan bila sudah keluar: hilang dari papan dan pilihan mekanik</span>
            </Label>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="mechanic-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
