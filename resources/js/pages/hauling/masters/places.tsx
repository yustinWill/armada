import { Link } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { Loader2, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import type { Option } from '@/types'

type Place = { id: number; code: string; name: string; kind: string; kindLabel: string }

export default function Places({ places, kinds }: { places: Place[]; kinds: Option[] }) {
  const can = useCan()
  const [editing, setEditing] = useState<Place | 'new' | null>(null)
  return (
    <AppLayout title="Pit & Pelabuhan" active="Master" description="Titik muat (pit tambang) dan titik bongkar (pelabuhan)."
      actions={can('masters') && <Button onClick={() => setEditing('new')}><Plus /> Tambah lokasi</Button>}>
      <Card className="gap-0 overflow-hidden py-0">
        <Table>
          <TableHeader className="bg-muted/50"><TableRow><TableHead className="pl-4">Kode</TableHead><TableHead>Nama</TableHead><TableHead>Jenis</TableHead><TableHead className="pr-4" /></TableRow></TableHeader>
          <TableBody>{places.map(p => (
            <TableRow key={p.id}>
              <TableCell className="pl-4 font-mono text-xs">{p.code}</TableCell><TableCell className="font-medium"><Link href={route('hauling.places.show', p.id)} className="text-primary hover:underline">{p.name}</Link></TableCell>
              <TableCell><Badge variant={p.kind === 'port' ? 'default' : 'secondary'}>{p.kindLabel}</Badge></TableCell>
              <TableCell className="pr-4 text-right">{can('masters') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(p)}><Pencil /></Button>}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      </Card>
      {editing && <PlaceForm place={editing === 'new' ? null : editing} kinds={kinds} onClose={() => setEditing(null)} />}
    </AppLayout>
  )
}

function PlaceForm({ place: p, kinds, onClose }: { place: Place | null; kinds: Option[]; onClose: () => void }) {
  const form = useForm({ code: p?.code ?? '', name: p?.name ?? '', kind: p?.kind ?? 'pit' })
  const submit = (e: React.FormEvent) => (e.preventDefault(), p ? form.put(route('hauling.places.update', p.id), { onSuccess: onClose }) : form.post(route('hauling.places.store'), { onSuccess: onClose }))
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{p ? `Ubah ${p.name}` : 'Tambah lokasi'}</DialogTitle></DialogHeader>
        <form id="place-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
          <Field label="Kode" required error={form.errors.code}><Input value={form.data.code} onChange={e => form.setData('code', e.target.value)} /></Field>
          <Field label="Nama" required error={form.errors.name}><Input value={form.data.name} onChange={e => form.setData('name', e.target.value)} /></Field>
          <Field label="Jenis" required error={form.errors.kind}>
            <Select items={kinds} value={form.data.kind} onValueChange={v => form.setData('kind', String(v))}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{kinds.map(k => <SelectItem key={k.value} value={String(k.value)}>{k.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="place-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
