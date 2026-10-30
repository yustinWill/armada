import { useForm } from '@inertiajs/react'
import { Loader2, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/data-table'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import AppLayout from '@/layouts/app-layout'
import { num } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Paginated } from '@/types'
import { useCan } from '@/lib/can'

type Period = { id: number; code: string; name: string; startsOn: string; endsOn: string; starts: string; ends: string; days: number; closed: boolean }
type Props = { periods: Paginated<Period>; filters: { q: string; sort: string | null; dir: string | null } }

export default function Periods({ periods, filters }: Props) {
  const can = useCan()
  const [editing, setEditing] = useState<Period | 'new' | null>(null)

  const columns: Column<Period>[] = [
    { key: 'name', label: 'Periode', render: p => <span className="font-medium">{p.name}</span> },
    { key: 'code', label: 'Kode', sortable: true, render: p => <span className="font-mono text-xs text-muted-foreground">{p.code}</span> },
    { key: 'starts_on', label: 'Mulai', sortable: true, render: p => p.starts },
    { key: 'ends', label: 'Sampai' },
    { key: 'days', label: 'Hari', align: 'right', render: p => num(p.days) },
    {
      key: 'closed', label: 'Status',
      render: p => <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', p.closed ? 'bg-muted text-muted-foreground' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300')}>{p.closed ? 'Ditutup' : 'Terbuka'}</span>,
    },
  ]

  return (
    <AppLayout title="Periode" active="Pengaturan" description="Periode gaji dan settlement perusahaan ini (biasanya 1–15 dan 16–akhir bulan)."
      actions={can('masters') && <Button onClick={() => setEditing('new')}><Plus /> Tambah periode</Button>}>
      <DataTable rows={periods} columns={columns} filters={filters} searchPlaceholder="Cari periode…"
        actions={p => can('masters') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(p)}><Pencil /></Button>} />
      {editing && <PeriodForm period={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </AppLayout>
  )
}

function PeriodForm({ period, onClose }: { period: Period | null; onClose: () => void }) {
  const form = useForm({ code: period?.code ?? '', name: period?.name ?? '', starts_on: period?.startsOn ?? '', ends_on: period?.endsOn ?? '' })
  const submit = () => {
    const done = { preserveScroll: true, onSuccess: onClose }
    period ? form.put(route('shared.periods.update', period.id), done) : form.post(route('shared.periods.store'), done)
  }

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{period ? `Ubah ${period.name}` : 'Tambah periode'}</DialogTitle>
          <DialogDescription>Slip sopir, settlement mitra, komisi mekanik dan potong dihitung per periode.</DialogDescription>
        </DialogHeader>
        <form id="period-form" onSubmit={e => (e.preventDefault(), submit())} className="grid gap-4 sm:grid-cols-2">
          <Field label="Kode" required error={form.errors.code}>
            <Input autoFocus value={form.data.code} placeholder="2026-11-P1" onChange={e => form.setData('code', e.target.value)} />
          </Field>
          <Field label="Nama" required error={form.errors.name}>
            <Input value={form.data.name} placeholder="Nov periode 1" onChange={e => form.setData('name', e.target.value)} />
          </Field>
          <Field label="Mulai" required error={form.errors.starts_on}>
            <Input type="date" value={form.data.starts_on} onChange={e => form.setData('starts_on', e.target.value)} />
          </Field>
          <Field label="Sampai" required error={form.errors.ends_on}>
            <Input type="date" value={form.data.ends_on} min={form.data.starts_on || undefined} onChange={e => form.setData('ends_on', e.target.value)} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="period-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
