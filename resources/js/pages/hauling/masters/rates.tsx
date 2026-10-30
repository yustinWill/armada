import { useForm } from '@inertiajs/react'
import { Loader2, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Field } from '@/components/field'
import { Pick } from '@/components/pick'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { num, rp, today } from '@/lib/format'
import type { Option } from '@/types'

type Rate = { id: number; customer_id: number; customer: string; validFrom: string; validFromLabel: string; rate_ton_km: number; weight_basis: string; basisLabel: string; shrink_tolerance_pct: number }

export default function Rates({ rates, bases, customers }: { rates: Rate[]; bases: Option[]; customers: Option[] }) {
  const can = useCan()
  const [editing, setEditing] = useState<Rate | 'new' | null>(null)
  return (
    <AppLayout title="Tarif Pelanggan" active="Master" description="Rp per ton-km mulai tanggal tertentu, berat yang ditagih, dan toleransi susut. Surat tugas memakai tarif yang berlaku pada tanggalnya."
      actions={can('masters') && <Button onClick={() => setEditing('new')}><Plus /> Tambah tarif</Button>}>
      <Card className="gap-0 overflow-hidden py-0">
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Pelanggan</TableHead><TableHead>Berlaku mulai</TableHead><TableHead className="text-right">Rp/ton-km</TableHead><TableHead>Berat ditagih</TableHead><TableHead className="text-right">Toleransi susut</TableHead><TableHead className="pr-4" />
          </TableRow></TableHeader>
          <TableBody>{rates.map(r => (
            <TableRow key={r.id}>
              <TableCell className="pl-4 font-medium">{r.customer}</TableCell><TableCell>{r.validFromLabel}</TableCell><TableCell className="text-right tabular-nums">{rp(r.rate_ton_km)}</TableCell>
              <TableCell>{r.basisLabel}</TableCell><TableCell className="text-right tabular-nums">{num(r.shrink_tolerance_pct * 100, 2)}%</TableCell>
              <TableCell className="pr-4 text-right">{can('masters') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(r)}><Pencil /></Button>}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      </Card>
      {editing && <RateForm rate={editing === 'new' ? null : editing} bases={bases} customers={customers} onClose={() => setEditing(null)} />}
    </AppLayout>
  )
}

function RateForm({ rate: r, bases, customers, onClose }: { rate: Rate | null; bases: Option[]; customers: Option[]; onClose: () => void }) {
  const form = useForm({
    customer_id: r?.customer_id ?? null as number | null, valid_from: r?.validFrom ?? today(), rate_ton_km: String(r?.rate_ton_km ?? ''),
    weight_basis: r?.weight_basis ?? 'destination', shrink_tolerance_pct: String(r ? r.shrink_tolerance_pct * 100 : 0.5),
  })
  const d = form.data
  const submit = (e: React.FormEvent) => (e.preventDefault(), r ? form.put(route('hauling.rates.update', r.id), { onSuccess: onClose }) : form.post(route('hauling.rates.store'), { onSuccess: onClose }))
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>{r ? 'Ubah tarif' : 'Tambah tarif'}</DialogTitle><DialogDescription>Tarif baru mulai berlaku pada tanggalnya; tarif lama tetap untuk tanggal sebelumnya.</DialogDescription></DialogHeader>
        <form id="rate-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Pelanggan" required error={form.errors.customer_id}><Pick options={customers} value={d.customer_id} onChange={v => form.setData('customer_id', v as number | null)} /></Field>
          <Field label="Berlaku mulai" required error={form.errors.valid_from}><Input type="date" value={d.valid_from} onChange={e => form.setData('valid_from', e.target.value)} /></Field>
          <Field label="Tarif (Rp per ton-km)" required error={form.errors.rate_ton_km}><Input type="number" value={d.rate_ton_km} onChange={e => form.setData('rate_ton_km', e.target.value)} /></Field>
          <Field label="Berat yang ditagih" required error={form.errors.weight_basis}>
            <Select items={bases} value={d.weight_basis} onValueChange={v => form.setData('weight_basis', String(v))}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{bases.map(b => <SelectItem key={b.value} value={String(b.value)}>{b.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Toleransi susut (%)" required error={form.errors.shrink_tolerance_pct}><Input type="number" step="0.01" value={d.shrink_tolerance_pct} onChange={e => form.setData('shrink_tolerance_pct', e.target.value)} /></Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="rate-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
