import { Link, router } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { Loader2, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/data-table'
import { Field } from '@/components/field'
import { Pick } from '@/components/pick'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { num, rp } from '@/lib/format'
import type { Option, Paginated } from '@/types'
import { type LegendItem } from '@/components/status-legend'
import { takeIntent } from '@/lib/intent'

type Truck = {
  id: number; code: string; plate: string | null; model: string | null; partner_id: number | null; partner: string | null
  inService: string | null; inServiceLabel: string | null; age: string | null; trips: number; income: number; active: boolean
  tank_liters: number | null; leasing_per_month: number; leasing_left: number; dp_per_month: number; dp_left: number
}
type Props = { trucks: Paginated<Truck>; filters: Record<string, string>; options: { partners: Option[] } }

const LEGEND: LegendItem[] = [
  ['Aktif', 'Dipakai: muncul di surat tugas, Status Truk dan laporan.'],
  [<span className="text-muted-foreground">Nonaktif</span>, 'Dijual atau tidak dipakai lagi; riwayatnya tetap ada.'],
]

export default function Trucks({ trucks, filters, options }: Props) {
  const can = useCan()
  // opened from Truk → Tindakan → Ubah data truk (with ?q=<code>, so the row is on this page)
  const [editing, setEditing] = useState<Truck | 'new' | null>(() => { const id = takeIntent().edit; return trucks.data.find(t => t.id === id) ?? null })
  const columns: Column<Truck>[] = [
    { key: 'code', label: 'Truk', sortable: true, render: t => <div><Link href={route('hauling.trucks.show', { truck: t.id })} className="font-semibold text-primary hover:underline">{t.code}</Link><div className="text-xs text-muted-foreground">{t.plate}</div></div> },
    { key: 'model', label: 'Tipe', className: 'text-muted-foreground' },
    { key: 'partner', label: 'Kepemilikan', render: t => t.partner ? <Badge>{t.partner}</Badge> : <Badge variant="secondary">Milik sendiri</Badge> },
    { key: 'inService', label: 'Beroperasi', render: t => t.inServiceLabel ? <div>{t.inServiceLabel}<div className="text-xs text-muted-foreground">{t.age}</div></div> : '–' },
    { key: 'trips_count', label: 'Ritase seumur', align: 'right', sortable: true, render: t => num(t.trips) },
    { key: 'income', label: 'Pendapatan seumur', align: 'right', render: t => rp(t.income) },
    { key: 'leasing_left', label: 'Sisa leasing', align: 'right', sortable: true, render: t => rp(t.leasing_left) },
    { key: 'dp_left', label: 'Sisa DP', align: 'right', render: t => rp(t.dp_left) },
    { key: 'active', label: 'Status', legend: LEGEND, render: t => t.active ? 'Aktif' : <span className="text-muted-foreground">Nonaktif</span> },
  ]
  return (
    <AppLayout title="Truk" active="Master" description="Truk sendiri dan truk mitra; ritase dan pendapatan dihitung sejak mulai beroperasi."
      actions={can('masters') && <Button onClick={() => setEditing('new')}><Plus /> Tambah truk</Button>}>
      <DataTable rows={trucks} columns={columns} filters={filters} searchPlaceholder="Cari kode, no. polisi, tipe…"
        toolbar={<Tabs value={filters.own ?? ''} onValueChange={v => router.get(location.pathname, { ...filters, own: String(v) || undefined }, { preserveState: true, replace: true })}>
          <TabsList><TabsTrigger value="">Semua</TabsTrigger><TabsTrigger value="1">Milik sendiri</TabsTrigger><TabsTrigger value="0">Mitra</TabsTrigger></TabsList>
        </Tabs>}
        actions={t => can('masters') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(t)}><Pencil /></Button>} />
      {editing && <TruckForm truck={editing === 'new' ? null : editing} partners={options.partners} onClose={() => setEditing(null)} />}
    </AppLayout>
  )
}

function TruckForm({ truck: t, partners, onClose }: { truck: Truck | null; partners: Option[]; onClose: () => void }) {
  const form = useForm({
    code: t?.code ?? '', plate: t?.plate ?? '', model: t?.model ?? '', partner_id: t?.partner_id ?? null as number | null,
    in_service_on: t?.inService ?? '', active: t?.active ?? true, tank_liters: t?.tank_liters == null ? '' : String(t.tank_liters),
    leasing_per_month: String(t?.leasing_per_month ?? 0), leasing_left: String(t?.leasing_left ?? 0), dp_per_month: String(t?.dp_per_month ?? 0), dp_left: String(t?.dp_left ?? 0),
  })
  const d = form.data
  const text = (k: 'code' | 'plate' | 'model', label: string, required = false) => (
    <Field label={label} required={required} error={form.errors[k]}><Input value={d[k]} onChange={e => form.setData(k, e.target.value)} /></Field>
  )
  const money = (k: 'leasing_per_month' | 'leasing_left' | 'dp_per_month' | 'dp_left', label: string, hint?: string) => (
    <Field label={label} error={form.errors[k]} hint={hint}><Input type="number" inputMode="numeric" value={d[k]} onChange={e => form.setData(k, e.target.value)} /></Field>
  )
  const submit = (e: React.FormEvent) => (e.preventDefault(), t ? form.put(route('hauling.trucks.update', t.id), { onSuccess: onClose }) : form.post(route('hauling.trucks.store'), { onSuccess: onClose }))
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader><DialogTitle>{t ? `Ubah ${t.code}` : 'Tambah truk'}</DialogTitle><DialogDescription>Kosongkan mitra untuk truk milik sendiri.</DialogDescription></DialogHeader>
        <form id="truck-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-4">
          {text('code', 'Kode lambung', true)}{text('plate', 'No. polisi')}
          <div className="sm:col-span-2">{text('model', 'Tipe')}</div>
          <Field label="Mitra" error={form.errors.partner_id} className="sm:col-span-2" hint="Kosong = milik sendiri">
            <Pick options={partners} value={d.partner_id} onChange={v => form.setData('partner_id', v as number | null)} placeholder="Cari mitra…" />
          </Field>
          <Field label="Mulai beroperasi" error={form.errors.in_service_on} hint="Awal hitungan umur dan laba seumur">
            <Input type="date" value={d.in_service_on} onChange={e => form.setData('in_service_on', e.target.value)} />
          </Field>
          <Field label="Kapasitas tangki (L)" error={form.errors.tank_liters} hint="Untuk estimasi solar di tangki">
            <Input type="number" inputMode="numeric" value={d.tank_liters} onChange={e => form.setData('tank_liters', e.target.value)} />
          </Field>
          <Label className="self-end pb-2 font-normal"><Checkbox checked={d.active} onCheckedChange={v => form.setData('active', !!v)} /> Aktif</Label>
          {money('leasing_per_month', 'Leasing per bulan', 'Separuhnya tiap periode 1–14 dan 15–akhir')}{money('leasing_left', 'Sisa leasing', 'Berkurang saat periode dikunci · 0 = sisa tidak dicatat')}{money('dp_per_month', 'Cicilan DP per bulan', 'Separuhnya tiap periode')}{money('dp_left', 'Sisa DP')}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="truck-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
