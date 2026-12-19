import { useForm } from '@/lib/use-form'
import { Loader2, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import type { Option } from '@/types'

type Company = { id: number; code: string; name: string; short: string; kind: string; kindLabel: string; periods: number; first: string | null; last: string | null; users: number }
type Props = { companies: Company[]; kinds: Option[]; periodCodes: Option[] }

export default function Companies({ companies, kinds, periodCodes }: Props) {
  const [editing, setEditing] = useState<Company | 'new' | null>(null)
  return (
    <AppLayout title="Perusahaan" actions={<Button onClick={() => setEditing('new')}><Plus /> Tambah perusahaan</Button>}>
      <Card className="gap-0 overflow-hidden py-0">
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Jenis</TableHead><TableHead>Kode</TableHead><TableHead>Nama</TableHead><TableHead>Singkatan</TableHead>
            <TableHead>Periode</TableHead><TableHead>Pengguna</TableHead><TableHead className="pr-4" />
          </TableRow></TableHeader>
          <TableBody>{companies.map(c => (
            <TableRow key={c.id}>
              <TableCell className="pl-4"><Badge variant="secondary">{c.kindLabel}</Badge></TableCell>
              <TableCell className="font-mono">{c.code}</TableCell>
              <TableCell className="font-medium">{c.name}</TableCell>
              <TableCell>{c.short}</TableCell>
              <TableCell className="text-muted-foreground">{c.periods ? `${c.periods} periode · ${c.first} – ${c.last}` : '–'}</TableCell>
              <TableCell>{c.users}</TableCell>
              <TableCell className="pr-4 text-right"><Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(c)}><Pencil /></Button></TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      </Card>
      {editing && <CompanyForm company={editing === 'new' ? null : editing} kinds={kinds} periodCodes={periodCodes} onClose={() => setEditing(null)} />}
    </AppLayout>
  )
}

function CompanyForm({ company: c, kinds, periodCodes, onClose }: { company: Company | null; kinds: Option[]; periodCodes: Option[]; onClose: () => void }) {
  const form = useForm({ code: c?.code ?? '', name: c?.name ?? '', short: c?.short ?? '', kind: c?.kind ?? '', start_period: '' })
  const d = form.data
  const submit = (e: React.FormEvent) => (e.preventDefault(), c ? form.put(route('companies.update', c.id), { onSuccess: onClose }) : form.post(route('companies.store'), { onSuccess: onClose }))
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{c ? `Ubah ${c.name}` : 'Tambah perusahaan'}</DialogTitle>
          <DialogDescription>{c ? 'Kode dan jenis tidak bisa diubah.' : 'Perusahaan baru mendapat semua periode dari yang dipilih, dengan tanggal yang sama seperti perusahaan lain. Pengguna dan perannya diatur di Pengguna & peran.'}</DialogDescription>
        </DialogHeader>
        <form id="company-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {!c && <Field label="Kode" required error={form.errors.code} hint="Huruf besar dan angka, 2–8 karakter; menjadi alamat /KODE">
            <Input className="font-mono" value={d.code} onChange={e => form.setData('code', e.target.value.toUpperCase())} />
          </Field>}
          {!c && <Field label="Jenis" required error={form.errors.kind}>
            <Select items={kinds} value={d.kind} onValueChange={v => form.setData('kind', String(v))}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Pilih jenis" /></SelectTrigger>
              <SelectContent>{kinds.map(k => <SelectItem key={k.value} value={String(k.value)}>{k.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>}
          <Field label="Nama" required error={form.errors.name}><Input value={d.name} onChange={e => form.setData('name', e.target.value)} /></Field>
          <Field label="Singkatan" required error={form.errors.short}><Input value={d.short} onChange={e => form.setData('short', e.target.value)} /></Field>
          {!c && <Field label="Periode mulai" required error={form.errors.start_period} className="sm:col-span-2">
            <Select items={periodCodes} value={d.start_period} onValueChange={v => form.setData('start_period', String(v))}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Pilih periode" /></SelectTrigger>
              <SelectContent>{periodCodes.map(p => <SelectItem key={p.value} value={String(p.value)}>{p.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="company-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
