import { type PeriodChoice, PeriodFilter, type ScopeValue } from '@/components/period-picker'
import { router } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { Loader2, Pencil, Plus, Trash2, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Confirm } from '@/components/confirm'
import { DataTable, type Column } from '@/components/data-table'
import { Field } from '@/components/field'
import { Pick } from '@/components/pick'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { rp, today } from '@/lib/format'
import type { Option, Paginated } from '@/types'
import { takeIntent } from '@/lib/intent'
import { TripLink, TruckLink } from '../links'

type Expense = {
  id: number; number: string; date: string; dateLabel: string; truckId: number; truck: string; kind: string; kindLabel: string
  tripId: number | null; trip: string | null; amount: number; note: string | null; fromWorkshop: boolean
}
type Props = {
  expenses: Paginated<Expense>
  total: number
  filters: Record<string, string | undefined>
  periods: PeriodChoice[]
  scope: ScopeValue
  kinds: Option[]
  trucks: Option[]
  trips: (Option & { truckId: number })[]
}

export default function Expenses({ expenses, total, filters, periods, scope, kinds, trucks, trips }: Props) {
  const [intent, setIntent] = useState(takeIntent) // opened from Truk → Tindakan: the new form, that truck filled in
  const [editing, setEditing] = useState<Expense | 'new' | null>(intent.create ? 'new' : null)
  const [deleting, setDeleting] = useState<Expense | null>(null)
  const can = useCan()
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })
  const select = (key: string, all: string, items: Option[], width = 'w-52') => (
    <Select items={[{ value: '', label: all }, ...items]} value={filters[key] ?? ''} onValueChange={v => reload({ [key]: String(v) || undefined })}>
      <SelectTrigger className={width}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="">{all}</SelectItem>
        {items.map(o => <SelectItem key={o.value} value={String(o.value)}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )

  const columns: Column<Expense>[] = [
    { key: 'number', label: 'No.', render: e => <span className="font-mono text-xs text-muted-foreground">{e.number}</span> },
    { key: 'date', label: 'Tanggal', sortable: true, render: e => e.dateLabel },
    { key: 'truck', label: 'Truk', render: e => <TruckLink id={e.truckId} code={e.truck} /> },
    { key: 'kind', label: 'Jenis', render: e => <Badge variant={e.fromWorkshop ? 'default' : 'secondary'}>{e.fromWorkshop && <Wrench />}{e.kindLabel}</Badge> },
    { key: 'trip', label: 'Ritase', render: e => (e.tripId && e.trip ? <TripLink id={e.tripId} number={e.trip} /> : '–') },
    { key: 'note', label: 'Keterangan', className: 'max-w-80 truncate text-muted-foreground' },
    { key: 'amount', label: 'Jumlah', align: 'right', sortable: true, render: e => rp(e.amount) },
  ]

  return (
    <AppLayout title="Biaya Lain" active="Harian"
      description={<>Biaya jalan per truk; tagihan Bengkel WSTA masuk otomatis dari work order. Total tersaring: <b className="text-foreground">{rp(total)}</b></>}
      actions={can('entry') && <Button onClick={() => setEditing('new')}><Plus /> Catat biaya</Button>}>
      <DataTable rows={expenses} columns={columns} filters={filters} searchPlaceholder="Cari no., truk, keterangan…"
        toolbar={<><PeriodFilter scope={scope} periods={periods} filters={filters} />{select('kind', 'Semua jenis', kinds)}</>}
        actions={e => e.fromWorkshop
          ? <span className="text-xs text-muted-foreground">dari work order</span>
          : can('entry') && <>
            <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(e)}><Pencil /></Button>
            <Button size="icon-sm" variant="ghost" aria-label="Hapus" className="text-destructive" onClick={() => setDeleting(e)}><Trash2 /></Button>
          </>}
      />
      {editing && <ExpenseForm expense={editing === 'new' ? null : editing} kinds={kinds.filter(k => k.value !== 'workshop')} trucks={trucks} trips={trips} truckId={intent.truck} onClose={() => (setEditing(null), setIntent(i => ({ ...i, truck: null })))} />}
      <Confirm open={!!deleting} title={`Hapus ${deleting?.number}?`} description={`${deleting?.kindLabel} ${rp(deleting?.amount)} untuk ${deleting?.truck}.`}
        confirmLabel="Hapus" destructive onCancel={() => setDeleting(null)}
        onConfirm={() => router.delete(route('hauling.expenses.destroy', deleting!.id), { onSuccess: () => setDeleting(null) })} />
    </AppLayout>
  )
}

function ExpenseForm({ expense, kinds, trucks, trips, truckId, onClose }: { expense: Expense | null; kinds: Option[]; trucks: Option[]; trips: Props['trips']; truckId?: number | null; onClose: () => void }) {
  const form = useForm({
    date: expense?.date ?? today(),
    truck_id: expense?.truckId ?? truckId ?? null as number | null,
    kind: expense?.kind ?? '',
    amount: String(expense?.amount ?? ''),
    trip_id: expense?.tripId ?? null as number | null,
    note: expense?.note ?? '',
  })
  const d = form.data
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    expense ? form.put(route('hauling.expenses.update', expense.id), { onSuccess: onClose }) : form.post(route('hauling.expenses.store'), { onSuccess: onClose })
  }

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{expense ? `Ubah ${expense.number}` : 'Catat biaya'}</DialogTitle>
          <DialogDescription>Masuk ke laba truk pada periodenya.</DialogDescription>
        </DialogHeader>
        <form id="expense-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Tanggal" required error={form.errors.date}><Input type="date" value={d.date} onChange={e => form.setData('date', e.target.value)} /></Field>
          <Field label="Truk" required error={form.errors.truck_id}>
            <Pick options={trucks} value={d.truck_id} onChange={v => form.setData(f => ({ ...f, truck_id: v as number | null, trip_id: null }))} placeholder="Cari truk…" />
          </Field>
          <Field label="Jenis" required error={form.errors.kind}>
            <Select items={kinds} value={d.kind || null} onValueChange={v => form.setData('kind', String(v ?? ''))}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Pilih jenis" /></SelectTrigger>
              <SelectContent>{kinds.map(k => <SelectItem key={k.value} value={String(k.value)}>{k.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Jumlah (Rp)" required error={form.errors.amount}><Input type="number" inputMode="numeric" value={d.amount} onChange={e => form.setData('amount', e.target.value)} /></Field>
          <Field label="Ritase (opsional)" error={form.errors.trip_id}>
            <Pick options={trips.filter(t => t.truckId === d.truck_id)} value={d.trip_id} onChange={v => form.setData('trip_id', v as number | null)}
              placeholder={d.truck_id ? 'Cari ritase…' : 'Pilih truk dulu'} />
          </Field>
          <Field label="Keterangan" error={form.errors.note}><Input value={d.note} onChange={e => form.setData('note', e.target.value)} /></Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="expense-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
