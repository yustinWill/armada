import { router } from '@inertiajs/react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import AppLayout from '@/layouts/app-layout'
import type { Paginated } from '@/types'
import { ContactForm, type ContactRow } from './contact-form'
import { useCan } from '@/lib/can'

type Props = {
  contacts: Paginated<ContactRow>
  filters: { role: string | null; status: string; q: string; sort: string | null; dir: string | null }
  roles: Record<string, string>
  inactive: number
}

export default function Contacts({ contacts, filters, roles, inactive }: Props) {
  const can = useCan()
  const [editing, setEditing] = useState<ContactRow | 'new' | null>(null)
  const [deleting, setDeleting] = useState<ContactRow | null>(null)
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })
  const roleItems = [{ value: '', label: 'Semua peran' }, ...Object.entries(roles).map(([value, label]) => ({ value, label }))]

  const columns: Column<ContactRow>[] = [
    { key: 'code', label: 'Kode', sortable: true, render: c => <span className="font-mono text-xs">{c.code}</span> },
    { key: 'name', label: 'Nama', sortable: true, render: c => <span className={cn('font-medium', !c.active && 'text-muted-foreground')}>{c.name}{!c.active && <Badge variant="outline" className="ml-2">Nonaktif</Badge>}</span> },
    { key: 'roles', label: 'Peran', render: c => <div className="flex flex-wrap gap-1">{c.roles.map(r => <Badge key={r} variant="secondary">{roles[r]}</Badge>)}</div> },
    { key: 'phone', label: 'Telepon', className: 'text-muted-foreground' },
    { key: 'note', label: 'Catatan', className: 'text-muted-foreground' },
  ]

  return (
    <AppLayout title="Kontak" active="Master" description="Pelanggan, pemasok, sopir, mekanik, karyawan dan mitra truk: satu daftar untuk semua perusahaan."
      actions={can('entry') && <Button onClick={() => setEditing('new')}><Plus /> Tambah kontak</Button>}>
      <DataTable
        rows={contacts}
        columns={columns}
        filters={filters}
        searchPlaceholder="Cari kode, nama, telepon…"
        toolbar={<>
          <Tabs value={filters.status} onValueChange={v => reload({ status: String(v) })}>
            <TabsList>
              <TabsTrigger value="active">Aktif</TabsTrigger>
              <TabsTrigger value="inactive">Nonaktif ({inactive})</TabsTrigger>
              <TabsTrigger value="all">Semua</TabsTrigger>
            </TabsList>
          </Tabs>
          <Select items={roleItems} value={filters.role ?? ''} onValueChange={v => reload({ role: String(v) || undefined })}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>{roleItems.map(r => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
          </Select>
        </>}
        actions={c => <>
          {can('entry') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(c)}><Pencil /></Button>}
          {can('entry') && <Button size="icon-sm" variant="ghost" aria-label="Hapus" className="text-destructive" onClick={() => setDeleting(c)}><Trash2 /></Button>}
        </>}
      />
      {editing && <ContactForm contact={editing === 'new' ? null : editing} roles={roles} onClose={() => setEditing(null)} />}
      <Dialog open={!!deleting} onOpenChange={o => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus [{deleting?.code}] {deleting?.name}?</DialogTitle>
            <DialogDescription>Kontak yang sudah dipakai di transaksi tidak bisa dihapus.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>Tidak</Button>
            <Button variant="destructive" onClick={() => router.delete(route('shared.contacts.destroy', deleting!.id), { preserveScroll: true, onFinish: () => setDeleting(null) })}>Ya, hapus</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  )
}
