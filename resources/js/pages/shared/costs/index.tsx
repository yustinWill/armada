import { type PeriodChoice, PeriodFilter, type ScopeValue } from '@/components/period-picker'
import { router } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Confirm } from '@/components/confirm'
import { DataTable, type Column } from '@/components/data-table'
import { Field } from '@/components/field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { rp, today } from '@/lib/format'
import type { Option, Paginated } from '@/types'

type Cost = { id: number; number: string; date: string; dateLabel: string; kind: string; kindLabel: string; amount: number; note: string | null }
type Props = {
  costs: Paginated<Cost>
  total: number
  filters: Record<string, string | undefined>
  periods: PeriodChoice[]
  scope: ScopeValue
  kinds: Option[]
}

/** Biaya Operasional (Bengkel, Kantin): running costs that Laba Rugi subtracts as beban. */
export default function Costs({ costs, total, filters, periods, scope, kinds }: Props) {
  const [editing, setEditing] = useState<Cost | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Cost | null>(null)
  const can = useCan()
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })

  const columns: Column<Cost>[] = [
    { key: 'number', label: 'No.', render: c => <span className="font-mono text-xs text-muted-foreground">{c.number}</span> },
    { key: 'date', label: 'Tanggal', sortable: true, render: c => c.dateLabel },
    { key: 'kind', label: 'Jenis', render: c => <Badge variant="secondary">{c.kindLabel}</Badge> },
    { key: 'note', label: 'Keterangan', className: 'max-w-80 truncate text-muted-foreground' },
    { key: 'amount', label: 'Jumlah', align: 'right', sortable: true, render: c => rp(c.amount) },
  ]

  return (
    <AppLayout title="Biaya Operasional" active="Periode"
      description={<>Listrik, sewa, bahan habis pakai dan biaya rutin lain; Laba Rugi menguranginya sebagai beban. Total tersaring: <b className="text-foreground">{rp(total)}</b></>}
      actions={can('payments') && <Button onClick={() => setEditing('new')}><Plus /> Catat biaya</Button>}>
      <DataTable rows={costs} columns={columns} filters={filters} searchPlaceholder="Cari no., keterangan…"
        toolbar={<>
          <PeriodFilter scope={scope} periods={periods} filters={filters} />
          <Select items={[{ value: '', label: 'Semua jenis' }, ...kinds]} value={filters.kind ?? ''} onValueChange={v => reload({ kind: String(v) || undefined })}>
            <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">Semua jenis</SelectItem>
              {kinds.map(o => <SelectItem key={o.value} value={String(o.value)}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </>}
        actions={c => can('payments') && <>
          <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(c)}><Pencil /></Button>
          <Button size="icon-sm" variant="ghost" aria-label="Hapus" className="text-destructive" onClick={() => setDeleting(c)}><Trash2 /></Button>
        </>}
      />
      {editing && <CostForm cost={editing === 'new' ? null : editing} kinds={kinds} onClose={() => setEditing(null)} />}
      <Confirm open={!!deleting} title={`Hapus ${deleting?.number}?`} description={`${deleting?.kindLabel} ${rp(deleting?.amount)}.`}
        confirmLabel="Hapus" destructive onCancel={() => setDeleting(null)}
        onConfirm={() => router.delete(route('shared.costs.destroy', deleting!.id), { onSuccess: () => setDeleting(null) })} />
    </AppLayout>
  )
}

function CostForm({ cost, kinds, onClose }: { cost: Cost | null; kinds: Option[]; onClose: () => void }) {
  const form = useForm({ date: cost?.date ?? today(), kind: cost?.kind ?? '', amount: String(cost?.amount ?? ''), note: cost?.note ?? '' })
  const d = form.data
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    cost ? form.put(route('shared.costs.update', cost.id), { onSuccess: onClose }) : form.post(route('shared.costs.store'), { onSuccess: onClose })
  }

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{cost ? `Ubah ${cost.number}` : 'Catat biaya'}</DialogTitle>
          <DialogDescription>Masuk ke Laba Rugi pada periode tanggalnya.</DialogDescription>
        </DialogHeader>
        <form id="cost-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Tanggal" required error={form.errors.date}><Input type="date" value={d.date} onChange={e => form.setData('date', e.target.value)} /></Field>
          <Field label="Jenis" required error={form.errors.kind}>
            <Select items={kinds} value={d.kind || null} onValueChange={v => form.setData('kind', String(v ?? ''))}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Pilih jenis" /></SelectTrigger>
              <SelectContent>{kinds.map(k => <SelectItem key={k.value} value={String(k.value)}>{k.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Jumlah (Rp)" required error={form.errors.amount}><Input type="number" inputMode="numeric" value={d.amount} onChange={e => form.setData('amount', e.target.value)} /></Field>
          <Field label="Keterangan" error={form.errors.note}><Input value={d.note} placeholder="Mis. PLN Oktober" onChange={e => form.setData('note', e.target.value)} /></Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="cost-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
