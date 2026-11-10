import { useForm } from '@/lib/use-form'
import { Loader2, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import type { Option } from '@/types'

type User = { id: number; name: string; email: string; active: boolean; group: string; roles: Record<string, string> }
type Company = { code: string; name: string; short: string }
type Props = { users: User[]; companies: Company[]; roles: Option[] }

const GROUP: Option[] = [{ value: '', label: 'Tidak ada (per perusahaan)' }, { value: 'owner', label: 'Pemilik: semua perusahaan, semua hak' }, { value: 'accountant', label: 'Akuntan: semua perusahaan, keuangan' }]

export default function Users({ users, companies, roles }: Props) {
  const [editing, setEditing] = useState<User | 'new' | null>(null)
  const label = (v: string) => roles.find(r => r.value === v)?.label ?? v
  return (
    <AppLayout title="Pengguna & peran" description="Pemilik dan akuntan melihat semua perusahaan. Yang lain diberi peran per perusahaan: Kepala menyetujui dan menutup periode, Admin mencatat transaksi harian, Kasir hanya kasir kantin."
      actions={<Button onClick={() => setEditing('new')}><Plus /> Tambah pengguna</Button>}>
      <Card className="gap-0 overflow-hidden py-0">
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Nama</TableHead><TableHead>Email</TableHead><TableHead>Grup</TableHead>
            {companies.map(c => <TableHead key={c.code}>{c.short}</TableHead>)}<TableHead className="pr-4" />
          </TableRow></TableHeader>
          <TableBody>{users.map(u => (
            <TableRow key={u.id} className={u.active ? undefined : 'text-muted-foreground'}>
              <TableCell className="pl-4 font-medium">{u.name}{!u.active && <Badge variant="outline" className="ml-2">Nonaktif</Badge>}</TableCell><TableCell className="text-muted-foreground">{u.email}</TableCell>
              <TableCell>{u.group ? <Badge>{label(u.group)}</Badge> : '–'}</TableCell>
              {companies.map(c => <TableCell key={c.code}>{u.group ? <span className="text-muted-foreground">semua</span> : u.roles[c.code] ? <Badge variant="secondary">{label(u.roles[c.code])}</Badge> : '–'}</TableCell>)}
              <TableCell className="pr-4 text-right"><Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(u)}><Pencil /></Button></TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      </Card>
      {editing && <UserForm user={editing === 'new' ? null : editing} companies={companies} roles={roles} onClose={() => setEditing(null)} />}
    </AppLayout>
  )
}

function UserForm({ user: u, companies, roles, onClose }: { user: User | null; companies: Company[]; roles: Option[]; onClose: () => void }) {
  const companyRoles: Option[] = [{ value: '', label: 'Tidak ada' }, ...roles.filter(r => ['kepala', 'admin', 'kasir'].includes(String(r.value)))]
  const form = useForm({
    name: u?.name ?? '', email: u?.email ?? '', password: '', group: u?.group ?? '', active: u?.active ?? true,
    roles: Object.fromEntries(companies.map(c => [c.code, u?.roles[c.code] ?? ''])) as Record<string, string>,
  })
  const d = form.data
  const submit = (e: React.FormEvent) => (e.preventDefault(), u ? form.put(route('users.update', u.id), { onSuccess: onClose }) : form.post(route('users.store'), { onSuccess: onClose }))
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{u ? `Ubah ${u.name}` : 'Tambah pengguna'}</DialogTitle><DialogDescription>Sopir dan mekanik tidak perlu akun; mereka cukup sebagai kontak.</DialogDescription></DialogHeader>
        <form id="user-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama" required error={form.errors.name}><Input value={d.name} onChange={e => form.setData('name', e.target.value)} /></Field>
          <Field label="Email" required error={form.errors.email}><Input type="email" value={d.email} onChange={e => form.setData('email', e.target.value)} /></Field>
          <Field label={u ? 'Kata sandi baru' : 'Kata sandi'} required={!u} error={form.errors.password} hint={u ? 'Kosongkan bila tidak diganti' : 'Minimal 8 karakter'}>
            <Input type="password" autoComplete="new-password" value={d.password} onChange={e => form.setData('password', e.target.value)} />
          </Field>
          <Field label="Peran grup" error={form.errors.group}>
            <Select items={GROUP} value={d.group} onValueChange={v => form.setData('group', String(v))}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{GROUP.map(g => <SelectItem key={g.value} value={String(g.value)}>{g.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          {!d.group && companies.map(c => (
            <Field key={c.code} label={`Peran di ${c.name}`} error={(form.errors as Record<string, string>)[`roles.${c.code}`]}>
              <Select items={companyRoles} value={d.roles[c.code]} onValueChange={v => form.setData('roles', { ...d.roles, [c.code]: String(v) })}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{companyRoles.map(r => <SelectItem key={r.value} value={String(r.value)}>{r.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          ))}
          {u && (
            <Field label="Status" error={form.errors.active} hint="Nonaktif: tidak bisa masuk, dan dikeluarkan dari semua perangkat. Riwayatnya tetap ada." className="sm:col-span-2">
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={d.active} onCheckedChange={on => form.setData('active', !!on)} /> Aktif</label>
            </Field>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="user-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
