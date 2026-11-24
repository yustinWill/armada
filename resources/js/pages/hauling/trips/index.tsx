import { type PeriodChoice, PeriodFilter, type ScopeValue } from '@/components/period-picker'
import { Link, router } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { AlertTriangle, Ban, Loader2, Pencil, Plus, Printer, Scale } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/data-table'
import { Field } from '@/components/field'
import { FilePicker } from '@/components/file-picker'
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
import { type LegendItem } from '@/components/status-legend'
import { takeIntent } from '@/lib/intent'
import { CustomerLink, DriverLink, RouteLink, TruckLink } from '../links'

type Trip = {
  id: number; number: string; date: string; dateLabel: string
  truckId: number; truck: string; driverId: number; driver: string; routeId: number; route: string; customerId: number; customer: string
  doNumber: string | null; status: 'open' | 'done' | 'cancelled'; pitKg: number | null; destinationKg: number | null
  shrink: number | null; shrinkTolerance: number; shrinkOver: boolean; advance: number; income: number
}
type Options = {
  portPrice: number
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
  periods: PeriodChoice[]
  scope: ScopeValue
  options: Options
}

export const TRIP_STATUS = {
  open: ['Berangkat', 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'],
  done: ['Selesai', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'],
  cancelled: ['Batal', 'bg-muted text-muted-foreground'],
} as const

export const TRIP_LEGEND: LegendItem[] = [
  [<StatusPill style={TRIP_STATUS.open} />, 'Sudah berangkat dari pit; timbangan tujuan belum dicatat (Catat tiba).'],
  [<StatusPill style={TRIP_STATUS.done} />, 'Tiba: netto tujuan tercatat, ritase dan pendapatan terhitung.'],
  [<StatusPill style={TRIP_STATUS.cancelled} />, 'Dibatalkan Kepala; tidak dihitung, uang jalan dikembalikan sopir.'],
]

const shrinkLabel = (s: number | null) => (s === null ? '–' : num(s * 100, 2) + '%')

export default function Trips({ trips, counts, filters, periods, scope, options }: Props) {
  const [intent, setIntent] = useState(takeIntent) // opened from Truk → Tindakan: the new form, that truck filled in
  const [editing, setEditing] = useState<Trip | 'new' | null>(intent.create ? 'new' : null)
  const [weighing, setWeighing] = useState<Trip | null>(null)
  const [cancelling, setCancelling] = useState<Trip | null>(null)
  const can = useCan()
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })

  const onRoad = filters.tab === 'open' // no weights or income yet: those columns would only be dashes
  const columns = ([
    { key: 'number', label: 'No.', sortable: true, render: t => <Link href={route('hauling.trips.show', t.id)} className="font-mono text-xs text-primary hover:underline">{t.number}</Link> },
    { key: 'date', label: 'Tanggal', sortable: true, render: t => t.dateLabel },
    // pairs share a cell so the money and the buttons fit beside each other on a laptop
    { key: 'truck', label: 'Truk · sopir', render: t => <><TruckLink id={t.truckId} code={t.truck} /><div className="text-xs"><DriverLink id={t.driverId} name={t.driver} /></div></> },
    { key: 'route', label: 'Rute · pelanggan', render: t => <><RouteLink id={t.routeId} code={t.route} /><div className="text-xs text-muted-foreground"><CustomerLink id={t.customerId} name={t.customer} /></div></> },
    { key: 'status', label: 'Status', legend: TRIP_LEGEND, render: t => <StatusPill style={TRIP_STATUS[t.status]} /> },
    {
      key: 'destination_kg', label: 'Netto · susut', align: 'right', sortable: true,
      render: t => <>{t.destinationKg ? num(t.destinationKg) + ' kg' : '–'}<div className="text-xs text-muted-foreground">{t.shrinkOver ? (
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex items-center gap-1 font-semibold text-red-600" />}><AlertTriangle className="size-3.5" />{shrinkLabel(t.shrink)}</TooltipTrigger>
          <TooltipContent>Melewati batas {num(t.shrinkTolerance * 100, 1)}% di kontrak pelanggan</TooltipContent>
        </Tooltip>
      ) : t.destinationKg ? shrinkLabel(t.shrink) : ''}</div></>,
    },
    { key: 'advance', label: 'Uang jalan', align: 'right', render: t => rp(t.advance) },
    { key: 'income', label: 'Pendapatan', align: 'right', sortable: true, render: t => <><span className="font-medium">{rp(t.income)}</span><div className="text-xs text-muted-foreground">uang jalan {rp(t.advance)}</div></> },
  ] as Column<Trip>[]).filter(c => !(onRoad ? ['destination_kg', 'income'] : ['advance']).includes(c.key))

  return (
    <AppLayout
      title="Surat Tugas & Ritase"
      active="Harian"
      description="Berangkat: admin pit menerbitkan surat tugas (uang jalan dibayar) dengan netto tambang. Tiba: admin pelabuhan mencatat netto tujuan dan solar yang diisi di sana."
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
              <TabsTrigger value="open">Menunggu tiba <Badge variant="secondary" className="ml-1 tabular-nums">{num(counts.open)}</Badge></TabsTrigger>
              <TabsTrigger value="done">Selesai</TabsTrigger>
              <TabsTrigger value="all">Semua</TabsTrigger>
            </TabsList>
          </Tabs>
          <PeriodFilter scope={scope} periods={periods} filters={filters} />
        </>}
        empty={filters.tab === 'open' ? 'Tidak ada surat tugas yang menunggu tiba.' : undefined}
        actions={t => <>
          {t.status === 'open' && can('entry') && (onRoad
            ? <Button size="sm" variant="outline" onClick={() => setWeighing(t)}><Scale /> Catat tiba</Button>
            : <Button size="icon-sm" variant="outline" aria-label="Catat tiba" title="Catat tiba" onClick={() => setWeighing(t)}><Scale /></Button>)}
          <Button size="icon-sm" variant="ghost" aria-label="Cetak" render={<a href={route('hauling.trips.print', t.id)} target="_blank" />}><Printer /></Button>
          {t.status === 'open' && <>
            {can('entry') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(t)}><Pencil /></Button>}
            {can('approve') && <Button size="icon-sm" variant="ghost" aria-label="Batalkan" className="text-destructive" onClick={() => setCancelling(t)}><Ban /></Button>}
          </>}
        </>}
      />

      {editing && <TripForm trip={editing === 'new' ? null : editing} options={options} truckId={intent.truck} onClose={() => (setEditing(null), setIntent(i => ({ ...i, truck: null })))} />}
      {weighing && <WeighForm trip={weighing} portPrice={options.portPrice} onClose={() => setWeighing(null)} />}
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

function TripForm({ trip, options: o, truckId, onClose }: { trip: Trip | null; options: Options; truckId?: number | null; onClose: () => void }) {
  const form = useForm({
    date: trip?.date ?? today(),
    truck_id: trip?.truckId ?? truckId ?? null as number | null,
    driver_id: trip?.driverId ?? null as number | null,
    route_id: trip?.routeId ?? null as number | null,
    customer_id: trip?.customerId ?? null as number | null,
    do_number: trip?.doNumber ?? '',
    pit_kg: trip?.pitKg == null ? '' : String(trip.pitKg),
    files: [] as File[],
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
    const done = { onSuccess: () => (keepOpen ? form.reset('truck_id', 'driver_id', 'do_number', 'pit_kg', 'files') : onClose()) }
    // a PUT can't carry files: send it as a POST that says PUT
    if (trip) form.transform(f => ({ ...f, _method: 'put' }))
    form.post(trip ? route('hauling.trips.update', trip.id) : route('hauling.trips.store'), done)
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
          <Field label="Netto tambang (kg)" error={form.errors.pit_kg} hint="Dari tiket timbang pit; bisa diisi saat tiba">
            <Input type="number" inputMode="numeric" value={d.pit_kg} onChange={e => form.setData('pit_kg', e.target.value)} />
          </Field>
          <Field label="Lampiran berangkat" error={form.errors.files ?? Object.entries(form.errors).find(([k]) => k.startsWith('files.'))?.[1]} className="sm:col-span-2" hint="Opsional: foto tiket timbang, DO">
            <FilePicker files={d.files} onChange={f => form.setData('files', f)} />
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

/** Tiba (port admin): destination netto, the fuel filled at the port, photos; it closes the trip. */
export function WeighForm({ trip, portPrice, onClose }: {
  trip: Pick<Trip, 'id' | 'number' | 'truck' | 'driver' | 'route' | 'pitKg' | 'shrinkTolerance'> & { destinationKg?: number | null; portLiters?: number | null; portFuelAmount?: number | null }
  portPrice: number; onClose: () => void
}) {
  // a Kepala correcting a finished Tiba starts from what was recorded
  const was = (v: number | null | undefined) => (v == null ? '' : String(v))
  const form = useForm({ pit_kg: '', destination_kg: was(trip.destinationKg), port_liters: was(trip.portLiters), port_fuel_amount: was(trip.portFuelAmount), files: [] as File[] })
  const d = form.data
  const pit = trip.pitKg ?? Number(d.pit_kg)
  const dest = Number(d.destination_kg)
  const shrink = pit > 0 && dest > 0 ? (pit - dest) / pit : null
  const fileError = form.errors.files ?? Object.entries(form.errors).find(([k]) => k.startsWith('files.'))?.[1]

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Tiba {trip.number}</DialogTitle>
          <DialogDescription>{trip.truck} · {trip.driver} · {trip.route}{trip.pitKg !== null && ` · netto tambang ${num(trip.pitKg)} kg`}</DialogDescription>
        </DialogHeader>
        <form id="weigh-form" onSubmit={e => (e.preventDefault(), form.post(route('hauling.trips.weigh', trip.id), { onSuccess: onClose }))} className="grid gap-4 sm:grid-cols-2">
          {trip.pitKg === null && (
            <Field label="Netto tambang (kg)" required error={form.errors.pit_kg} hint="Belum diisi saat berangkat">
              <Input type="number" inputMode="numeric" value={d.pit_kg} onChange={e => form.setData('pit_kg', e.target.value)} />
            </Field>
          )}
          <Field label="Netto tujuan (kg)" required error={form.errors.destination_kg}>
            <Input type="number" inputMode="numeric" autoFocus value={d.destination_kg} onChange={e => form.setData('destination_kg', e.target.value)} />
          </Field>
          <Field label="Solar diisi di pelabuhan (L)" error={form.errors.port_liters} hint="Kosongkan kalau tidak isi">
            <Input type="number" inputMode="decimal" value={d.port_liters}
              onChange={e => form.setData(f => ({ ...f, port_liters: e.target.value, port_fuel_amount: e.target.value ? String(Math.round(Number(e.target.value) * portPrice)) : '' }))} />
          </Field>
          <Field label="Nilai nota solar (Rp)" error={form.errors.port_fuel_amount} hint={`Terisi dari harga pelabuhan Rp ${num(portPrice)}/L; samakan dengan nota`}>
            <Input type="number" inputMode="numeric" value={d.port_fuel_amount} onChange={e => form.setData('port_fuel_amount', e.target.value)} />
          </Field>
          <Field label="Lampiran tiba" error={fileError} className="sm:col-span-2" hint="Opsional: foto tiket timbang tujuan, nota solar">
            <FilePicker files={d.files} onChange={f => form.setData('files', f)} />
          </Field>
        </form>
        <div className={cn('rounded-lg border p-3 text-sm', shrink !== null && shrink > trip.shrinkTolerance && 'border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300')}>
          Susut: <b>{shrinkLabel(shrink)}</b> <span className="text-muted-foreground">(batas {num(trip.shrinkTolerance * 100, 1)}%)</span>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="weigh-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan tiba</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
