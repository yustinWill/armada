import { Link, router, useForm } from '@inertiajs/react'
import { AlertTriangle, Ban, Loader2, Pencil, Plus, Printer, Scale } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/data-table'
import { Field } from '@/components/field'
import { Pick } from '@/components/pick'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { num, rp, today } from '@/lib/format'
import { StatusPill } from '@/components/status-pill'
import { cn } from '@/lib/utils'
import type { Option, Paginated } from '@/types'

type Trip = {
  id: number; number: string; date: string; dateLabel: string
  truckId: number; truck: string; driverId: number; driver: string; routeId: number; route: string; customerId: number; customer: string
  doNumber: string | null; status: 'open' | 'done' | 'cancelled'; pitKg: number | null; destinationKg: number | null
  shrink: number | null; shrinkTolerance: number; shrinkOver: boolean; advance: number; income: number
}
type Options = {
  advancePct: number
  trucks: Option[]; drivers: Option[]; customers: Option[]
  routes: (Option & { km: number; standardLiters: number; defaultWage: number })[]
  wages: { truck: number; route: number; amount: number }[]
  rates: { customer: number; from: string; rate: number; basis: string }[]
}
type Props = {
  trips: Paginated<Trip>
  counts: { open: number; done: number; total: number }
  filters: { tab: string; q: string; period: string | null; sort: string | null; dir: string | null }
  periods: Option[]
  options: Options
}

export const TRIP_STATUS = {
  open: ['Berangkat', 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'],
  done: ['Selesai', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'],
  cancelled: ['Batal', 'bg-muted text-muted-foreground'],
} as const

const shrinkLabel = (s: number | null) => (s === null ? '–' : num(s * 100, 2) + '%')

export default function Trips({ trips, counts, filters, periods, options }: Props) {
  const [editing, setEditing] = useState<Trip | 'new' | null>(null)
  const [weighing, setWeighing] = useState<Trip | null>(null)
  const [cancelling, setCancelling] = useState<Trip | null>(null)
  const can = useCan()
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })

  const columns: Column<Trip>[] = [
    { key: 'number', label: 'No.', sortable: true, render: t => <Link href={route('hauling.trips.show', t.id)} className="font-mono text-xs text-primary hover:underline">{t.number}</Link> },
    { key: 'date', label: 'Tanggal', sortable: true, render: t => t.dateLabel },
    { key: 'truck', label: 'Truk', render: t => <span className="font-semibold">{t.truck}</span> },
    { key: 'driver', label: 'Sopir' },
    { key: 'route', label: 'Rute' },
    { key: 'customer', label: 'Pelanggan', className: 'text-muted-foreground' },
    { key: 'status', label: 'Status', render: t => <StatusPill style={TRIP_STATUS[t.status]} /> },
    { key: 'destination_kg', label: 'Netto tujuan', align: 'right', sortable: true, render: t => (t.destinationKg ? num(t.destinationKg) + ' kg' : '–') },
    {
      key: 'shrink', label: 'Susut', align: 'right',
      render: t => t.shrinkOver ? (
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex items-center gap-1 font-semibold text-red-600" />}><AlertTriangle className="size-3.5" />{shrinkLabel(t.shrink)}</TooltipTrigger>
          <TooltipContent>Melewati batas {num(t.shrinkTolerance * 100, 1)}% di kontrak pelanggan</TooltipContent>
        </Tooltip>
      ) : shrinkLabel(t.shrink),
    },
    { key: 'advance', label: 'Uang jalan', align: 'right', render: t => rp(t.advance) },
    { key: 'income', label: 'Pendapatan', align: 'right', sortable: true, render: t => <span className="font-medium">{rp(t.income)}</span> },
  ]

  return (
    <AppLayout
      title="Surat Tugas & Ritase"
      active="Harian"
      description="Terbitkan surat tugas (uang jalan dibayar), cetak, lalu isi timbangan saat truk kembali."
      actions={can('entry') && <Button onClick={() => setEditing('new')}><Plus /> Buat surat tugas</Button>}
    >
      <DataTable
        rows={trips}
        columns={columns}
        filters={filters}
        searchPlaceholder="Cari no., DO, truk, sopir…"
        toolbar={<>
          <Tabs value={filters.tab} onValueChange={v => reload({ tab: String(v) })}>
            <TabsList>
              <TabsTrigger value="open">Berangkat <Badge variant="secondary" className="ml-1 tabular-nums">{num(counts.open)}</Badge></TabsTrigger>
              <TabsTrigger value="done">Selesai</TabsTrigger>
              <TabsTrigger value="all">Semua</TabsTrigger>
            </TabsList>
          </Tabs>
          <Select items={[{ value: '', label: 'Semua periode' }, ...periods]} value={filters.period ?? ''} onValueChange={v => reload({ period: String(v) || undefined })}>
            <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">Semua periode</SelectItem>
              {periods.map(p => <SelectItem key={p.value} value={String(p.value)}>{p.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </>}
        empty={filters.tab === 'open' ? 'Tidak ada surat tugas yang sedang berjalan.' : undefined}
        actions={t => <>
          {t.status === 'open' && can('entry') && <Button size="sm" variant="outline" onClick={() => setWeighing(t)}><Scale /> Isi timbangan</Button>}
          <Button size="icon-sm" variant="ghost" aria-label="Cetak" render={<a href={route('hauling.trips.print', t.id)} target="_blank" />}><Printer /></Button>
          {t.status === 'open' && <>
            {can('entry') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(t)}><Pencil /></Button>}
            {can('approve') && <Button size="icon-sm" variant="ghost" aria-label="Batalkan" className="text-destructive" onClick={() => setCancelling(t)}><Ban /></Button>}
          </>}
        </>}
      />

      {editing && <TripForm trip={editing === 'new' ? null : editing} options={options} onClose={() => setEditing(null)} />}
      {weighing && <WeighForm trip={weighing} onClose={() => setWeighing(null)} />}
      <Dialog open={!!cancelling} onOpenChange={o => !o && setCancelling(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Batalkan {cancelling?.number}?</DialogTitle>
            <DialogDescription>Uang jalan {rp(cancelling?.advance)} yang sudah dibayar harus dikembalikan sopir.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelling(null)}>Tidak</Button>
            <Button variant="destructive" onClick={() => router.post(route('hauling.trips.cancel', cancelling!.id), {}, { onSuccess: () => setCancelling(null) })}>Ya, batalkan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  )
}

function TripForm({ trip, options: o, onClose }: { trip: Trip | null; options: Options; onClose: () => void }) {
  const form = useForm({
    date: trip?.date ?? today(),
    truck_id: trip?.truckId ?? null as number | null,
    driver_id: trip?.driverId ?? null as number | null,
    route_id: trip?.routeId ?? null as number | null,
    customer_id: trip?.customerId ?? null as number | null,
    do_number: trip?.doNumber ?? '',
  })
  const d = form.data
  const preview = useMemo(() => {
    const r = o.routes.find(x => x.value === d.route_id)
    const wage = r && d.truck_id ? (o.wages.find(w => w.truck === d.truck_id && w.route === d.route_id)?.amount ?? r.defaultWage) : null
    const rate = d.customer_id ? [...o.rates].reverse().find(x => x.customer === d.customer_id && x.from <= d.date) : undefined
    return { r, wage, rate }
  }, [d, o])
  const [another, setAnother] = useState(false)
  const submit = (keepOpen: boolean) => {
    setAnother(keepOpen)
    const done = { onSuccess: () => (keepOpen ? form.reset('truck_id', 'driver_id', 'do_number') : onClose()) }
    trip ? form.put(route('hauling.trips.update', trip.id), done) : form.post(route('hauling.trips.store'), done)
  }

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{trip ? `Ubah ${trip.number}` : 'Buat surat tugas'}</DialogTitle>
          <DialogDescription>Upah, uang jalan, dan tarif diambil dari master saat surat tugas terbit.</DialogDescription>
        </DialogHeader>
        <form id="trip-form" onSubmit={e => (e.preventDefault(), submit(false))} className="grid gap-4 sm:grid-cols-3">
          <Field label="Tanggal" required error={form.errors.date}>
            <Input type="date" value={d.date} onChange={e => form.setData('date', e.target.value)} />
          </Field>
          <Field label="Truk" required error={form.errors.truck_id}>
            <Pick options={o.trucks} value={d.truck_id} onChange={v => form.setData('truck_id', v as number | null)} placeholder="Cari truk…" invalid={!!form.errors.truck_id} />
          </Field>
          <Field label="Sopir" required error={form.errors.driver_id}>
            <Pick options={o.drivers} value={d.driver_id} onChange={v => form.setData('driver_id', v as number | null)} placeholder="Cari sopir…" invalid={!!form.errors.driver_id} />
          </Field>
          <Field label="Rute" required error={form.errors.route_id} className="sm:col-span-2">
            <Pick options={o.routes} value={d.route_id} onChange={v => form.setData('route_id', v as number | null)} placeholder="Cari rute…" invalid={!!form.errors.route_id} />
          </Field>
          <Field label="Pelanggan" required error={form.errors.customer_id}>
            <Pick options={o.customers} value={d.customer_id} onChange={v => form.setData('customer_id', v as number | null)} placeholder="Cari pelanggan…" invalid={!!form.errors.customer_id} />
          </Field>
          <Field label="No. DO" error={form.errors.do_number}>
            <Input value={d.do_number} onChange={e => form.setData('do_number', e.target.value)} placeholder="Opsional" />
          </Field>
        </form>
        <div className="grid gap-3 rounded-lg border bg-muted/40 p-4 sm:grid-cols-4">
          {[
            ['Upah sopir', preview.wage !== null ? rp(preview.wage) : '–'],
            ['Uang jalan (dibayar sekarang)', preview.wage !== null ? rp(preview.wage * o.advancePct) : '–'],
            ['Tarif pelanggan', preview.rate ? `${rp(preview.rate.rate)}/ton-km · ${preview.rate.basis}` : d.customer_id ? 'Belum ada tarif!' : '–'],
            ['Standar solar', preview.r ? `${num(preview.r.standardLiters)} L · ${num(preview.r.km)} km` : '–'],
          ].map(([label, value], i) => (
            <div key={label}>
              <div className="text-xs text-muted-foreground">{label}</div>
              <div className={cn('text-sm', i === 1 && 'font-semibold', value === 'Belum ada tarif!' && 'font-semibold text-destructive')}>{value}</div>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          {!trip && <Button variant="secondary" disabled={form.processing} onClick={() => submit(true)}>{form.processing && another && <Loader2 className="animate-spin" />} Buat &amp; buat lagi</Button>}
          <Button type="submit" form="trip-form" disabled={form.processing}>{form.processing && !another && <Loader2 className="animate-spin" />} {trip ? 'Simpan' : 'Buat'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function WeighForm({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const form = useForm({ pit_kg: '', destination_kg: '' })
  const pit = Number(form.data.pit_kg)
  const dest = Number(form.data.destination_kg)
  const shrink = pit > 0 && dest > 0 ? (pit - dest) / pit : null

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Timbangan {trip.number}</DialogTitle>
          <DialogDescription>{trip.truck} · {trip.driver} · {trip.route}</DialogDescription>
        </DialogHeader>
        <form id="weigh-form" onSubmit={e => (e.preventDefault(), form.put(route('hauling.trips.weigh', trip.id), { onSuccess: onClose }))} className="grid gap-4 sm:grid-cols-2">
          <Field label="Netto tambang (kg)" required error={form.errors.pit_kg}>
            <Input type="number" inputMode="numeric" autoFocus value={form.data.pit_kg} onChange={e => form.setData('pit_kg', e.target.value)} />
          </Field>
          <Field label="Netto tujuan (kg)" required error={form.errors.destination_kg}>
            <Input type="number" inputMode="numeric" value={form.data.destination_kg} onChange={e => form.setData('destination_kg', e.target.value)} />
          </Field>
        </form>
        <div className={cn('rounded-lg border p-3 text-sm', shrink !== null && shrink > trip.shrinkTolerance && 'border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300')}>
          Susut: <b>{shrinkLabel(shrink)}</b> <span className="text-muted-foreground">(batas {num(trip.shrinkTolerance * 100, 1)}%)</span>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="weigh-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan timbangan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
