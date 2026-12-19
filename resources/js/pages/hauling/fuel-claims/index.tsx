import { type PeriodChoice, PeriodFilter, type ScopeValue } from '@/components/period-picker'
import { Link, router } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { Check, CheckCheck, Loader2, Pencil, Plus, Scissors } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Confirm } from '@/components/confirm'
import { DataTable, type Column } from '@/components/data-table'
import { Field } from '@/components/field'
import { Pick } from '@/components/pick'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { ClaimVariance, litersOver } from '../claim-variance'
import { num, pct, rp, today } from '@/lib/format'
import { StatusPill } from '@/components/status-pill'
import { cn } from '@/lib/utils'
import type { Option, Paginated } from '@/types'
import { type LegendItem } from '@/components/status-legend'
import { takeIntent } from '@/lib/intent'
import { DriverLink, TruckLink } from '../links'

type Claim = {
  id: number; number: string; date: string; dateLabel: string; truckId: number; truck: string; driverId: number; driver: string
  trips: number; portLiters: number; wstaLiters: number; liters: number; standard: number; variance: number; over: boolean
  amount: number; excess: number; status: 'pending' | 'approved' | 'deducted'; note: string | null; twins: Twin[]
}
type TripOption = Option & { standard: number; driverId: number; onClaim: boolean; portLiters: number | null; portAmount: number | null }
type Props = {
  claims: Paginated<Claim>
  counts: { pending: number; approved: number; deducted: number }
  bulk: { ids: number[]; amount: number; twins: number } | null
  filters: Record<string, string | undefined>
  periods: PeriodChoice[]
  scope: ScopeValue
  settings: { tolerance: number; toleranceLiters: number; toleranceLabel: string; portPrice: number; wstaPrice: number }
  options: { trucks: Option[]; drivers: Option[] }
}

export const CLAIM_STATUS = {
  pending: ['Menunggu', 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'],
  approved: ['Disetujui', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'],
  deducted: ['Dipotong', 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300'],
} as const

export const CLAIM_LEGEND: LegendItem[] = [
  [<StatusPill style={CLAIM_STATUS.pending} />, 'Belum diputuskan Kepala Hauling.'],
  [<StatusPill style={CLAIM_STATUS.approved} />, 'Diterima tanpa potongan.'],
  [<StatusPill style={CLAIM_STATUS.deducted} />, 'Solar melebihi standar + toleransi; kelebihannya dipotong dari slip sopir.'],
]

export type Twin = { id: number; number: string }

/** "dobel?": the truck has another claim on the same date, maybe the same fill entered twice. */
export function Twins({ twins }: { twins: Twin[] }) {
  if (!twins.length) return null
  return <span title={`Ada klaim lain untuk truk ini di tanggal yang sama: ${twins.map(t => t.number).join(', ')}. Cek apakah pengisian yang sama tercatat dua kali.`}
    className="ml-1.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">dobel?</span>
}

export default function FuelClaims({ claims, counts, bulk, filters, periods, scope, settings, options }: Props) {
  const [intent, setIntent] = useState(takeIntent) // opened from Truk → Tindakan: the new form, that truck filled in
  const [editing, setEditing] = useState<Claim | 'new' | null>(intent.create ? 'new' : null)
  const [deciding, setDeciding] = useState<{ claim: Claim; action: 'approve' | 'deduct' } | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const can = useCan()
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })

  const columns: Column<Claim>[] = [
    { key: 'number', label: 'No.', sortable: true, render: c => <><Link href={route('hauling.fuel-claims.show', c.id)} className="font-mono text-xs text-primary hover:underline">{c.number}</Link><Twins twins={c.twins} /></> },
    // pairs share a cell so everything fits beside the buttons on a laptop
    { key: 'date', label: 'Tanggal', sortable: true, render: c => <>{c.dateLabel}<div className="text-xs text-muted-foreground">{c.trips} rit</div></> },
    { key: 'truck', label: 'Truk · sopir', render: c => <><TruckLink id={c.truckId} code={c.truck} /><div className="text-xs"><DriverLink id={c.driverId} name={c.driver} /></div></> },
    { key: 'liters', label: 'Diklaim', align: 'right', render: c => <>{num(c.liters)} L<div className="text-xs text-muted-foreground">standar {num(c.standard)}</div></> },
    { key: 'variance', label: 'Selisih', align: 'right', render: c => <ClaimVariance claimId={c.id} variance={c.variance} over={c.over} liters={c.liters} standard={c.standard} trips={c.trips} /> },
    { key: 'amount', label: 'Nilai', align: 'right', sortable: true, render: c => rp(c.amount) },
    { key: 'status', label: 'Status', legend: CLAIM_LEGEND, render: c => <StatusPill style={CLAIM_STATUS[c.status]} /> },
  ]

  return (
    <AppLayout title="Klaim Solar" active="Harian"
      description={`Toleransi ${settings.toleranceLabel}${settings.toleranceLiters > 0 ? ', yang lebih besar' : ''}`}
      actions={<>
        {can('approve') && !!bulk?.ids.length && <Button variant="outline" onClick={() => setBulkOpen(true)}><CheckCheck /> Setujui {num(bulk.ids.length)} dalam toleransi</Button>}
        {can('entry') && <Button onClick={() => setEditing('new')}><Plus /> Klaim baru</Button>}
      </>}>
      <DataTable rows={claims} columns={columns} filters={filters} searchPlaceholder="Cari no., truk, sopir…"
        toolbar={<>
          <Tabs value={filters.tab} onValueChange={v => reload({ tab: String(v), view: undefined, period: undefined, from: undefined, to: undefined })}>
            <TabsList>
              <TabsTrigger value="pending">Menunggu <Badge variant="secondary" className="ml-1">{num(counts.pending)}</Badge></TabsTrigger>
              <TabsTrigger value="approved">Disetujui</TabsTrigger>
              <TabsTrigger value="deducted">Dipotong</TabsTrigger>
              <TabsTrigger value="all">Semua</TabsTrigger>
            </TabsList>
          </Tabs>
          <PeriodFilter scope={scope} periods={periods} filters={filters} />
          <Label className="font-normal">
            <Checkbox checked={filters.over === '1'} onCheckedChange={v => reload({ over: v ? '1' : undefined })} /> Melewati batas
          </Label>
        </>}
        actions={c => c.status === 'pending' && <>
          {can('approve') && <Button size="sm" variant="outline" onClick={() => setDeciding({ claim: c, action: 'approve' })}><Check /> Setujui</Button>}
          {can('approve') && c.excess > 0 && <Button size="sm" variant="outline" className="text-destructive" onClick={() => setDeciding({ claim: c, action: 'deduct' })}><Scissors /> Potong</Button>}
          {can('entry') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(c)}><Pencil /></Button>}
        </>}
      />

      {editing && <ClaimForm claim={editing === 'new' ? null : editing} options={options} settings={settings} truckId={intent.truck} onClose={() => (setEditing(null), setIntent(i => ({ ...i, truck: null })))} />}
      <Confirm
        open={!!deciding}
        title={deciding?.action === 'deduct' ? `Potong kelebihan ${deciding.claim.number}?` : `Setujui ${deciding?.claim.number}?`}
        description={deciding?.action === 'deduct'
          ? `Kelebihan di atas standar + toleransi sebesar ${rp(deciding.claim.excess)} dipotong dari slip sopir berikutnya.`
          : deciding?.claim.over ? `Klaim ini ${pct(deciding.claim.variance)} dari standar. Setujui seluruhnya tanpa potongan?` : 'Klaim disetujui seluruhnya.'}
        confirmLabel={deciding?.action === 'deduct' ? 'Potong' : 'Setujui'}
        destructive={deciding?.action === 'deduct'}
        onCancel={() => setDeciding(null)}
        onConfirm={() => router.post(route(`hauling.fuel-claims.${deciding!.action}`, deciding!.claim.id), {}, { onSuccess: () => setDeciding(null) })}
      />
      {bulk && <Confirm
        open={bulkOpen}
        title={`Setujui ${num(bulk.ids.length)} klaim sekaligus?`}
        description={`Semua klaim menunggu${scope.view === 'all' ? '' : ` di ${scope.label}`} yang tidak melewati batas toleransi, total ${rp(bulk.amount)}.`
          + ' Klaim yang melewati batas tetap diputuskan satu per satu'
          + (bulk.twins ? `, begitu juga ${num(bulk.twins)} klaim yang mungkin dobel (ada klaim lain untuk truk itu di tanggal yang sama).` : '.')}
        confirmLabel="Setujui semua"
        onCancel={() => setBulkOpen(false)}
        onConfirm={() => router.post(route('hauling.fuel-claims.approve-many'), { ids: bulk.ids }, { preserveScroll: true, onSuccess: () => setBulkOpen(false) })}
      />}
    </AppLayout>
  )
}

function ClaimForm({ claim, options, settings, truckId, onClose }: { claim: Claim | null; options: Props['options']; settings: Props['settings']; truckId?: number | null; onClose: () => void }) {
  const form = useForm({
    date: claim?.date ?? today(),
    truck_id: claim?.truckId ?? truckId ?? null as number | null,
    driver_id: claim?.driverId ?? null as number | null,
    trip_ids: [] as number[],
    port_liters: String(claim?.portLiters ?? ''),
    wsta_liters: String(claim?.wstaLiters ?? '0'),
    note: claim?.note ?? '',
  })
  const [trips, setTrips] = useState<TripOption[] | null>(null)
  const d = form.data

  useEffect(() => {
    if (!d.truck_id) return setTrips(null)
    fetch(route('hauling.fuel-claims.trips', { truck_id: d.truck_id, claim_id: claim?.id }), { headers: { Accept: 'application/json' } })
      .then(r => r.json())
      .then((list: TripOption[]) => {
        setTrips(list)
        // editing: start with the claim's own trips ticked; after a truck change keep only ticks still offered
        const own = list.filter(t => t.onClaim).map(t => t.value as number)
        form.setData('trip_ids', own.length && !d.trip_ids.length ? own : d.trip_ids.filter(id => list.some(t => t.value === id)))
      })
  }, [d.truck_id])

  const picked = (trips ?? []).filter(t => d.trip_ids.includes(t.value as number))
  const standard = picked.reduce((s, t) => s + t.standard, 0)
  // every ticked trip had its port fuel recorded at Tiba: the port litres and rupiah come from those receipts
  const fromTiba = picked.length > 0 && picked.every(t => t.portLiters !== null)
  const portLiters = fromTiba ? picked.reduce((s, t) => s + (t.portLiters ?? 0), 0) : Number(d.port_liters || 0)
  useEffect(() => { if (fromTiba) form.setData('port_liters', String(portLiters)) }, [fromTiba, portLiters])
  const liters = portLiters + Number(d.wsta_liters || 0)
  const amount = (fromTiba ? picked.reduce((s, t) => s + (t.portAmount ?? 0), 0) : portLiters * settings.portPrice) + Number(d.wsta_liters || 0) * settings.wstaPrice
  const variance = standard ? (liters - standard) / standard : null
  // the same rule as Setting::fuelAllowance: the larger of the percent and the litres per ritase
  const allowed = standard + Math.max(standard * settings.tolerance, settings.toleranceLiters * picked.length)
  // ticking a trip also fills in its driver when none is chosen yet
  const toggle = (id: number, on: boolean) => form.setData(f => ({
    ...f,
    trip_ids: on ? [...f.trip_ids, id] : f.trip_ids.filter(x => x !== id),
    driver_id: f.driver_id ?? (on ? trips?.find(t => t.value === id)?.driverId ?? null : null),
  }))
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    claim ? form.put(route('hauling.fuel-claims.update', claim.id), { onSuccess: onClose }) : form.post(route('hauling.fuel-claims.store'), { onSuccess: onClose })
  }

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{claim ? `Ubah ${claim.number}` : 'Klaim solar baru'}</DialogTitle>
          <DialogDescription>Satu klaim bisa mencakup beberapa ritase truk yang sama.</DialogDescription>
        </DialogHeader>
        <form id="claim-form" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <Field label="Tanggal" required error={form.errors.date}><Input type="date" value={d.date} onChange={e => form.setData('date', e.target.value)} /></Field>
          <Field label="Truk" required error={form.errors.truck_id} className="sm:col-span-2">
            <Pick options={options.trucks} value={d.truck_id} onChange={v => form.setData('truck_id', v as number | null)} placeholder="Cari truk…" />
          </Field>
          <Field label="Sopir" required error={form.errors.driver_id}>
            <Pick options={options.drivers} value={d.driver_id} onChange={v => form.setData('driver_id', v as number | null)} placeholder="Cari sopir…" />
          </Field>
          <Field label="Ritase yang diklaim" required error={form.errors.trip_ids ?? Object.entries(form.errors).find(([k]) => k.startsWith('trip_ids.'))?.[1]} className="sm:col-span-4">
            <div className="max-h-48 overflow-y-auto rounded-lg border p-2">
              {!d.truck_id && <p className="p-2 text-sm text-muted-foreground">Pilih truk dulu.</p>}
              {d.truck_id && trips?.length === 0 && <p className="p-2 text-sm text-muted-foreground">Tidak ada ritase selesai yang belum diklaim.</p>}
              {trips?.map(t => (
                <Label key={t.value} className="flex items-center gap-2 rounded-md px-2 py-1.5 font-normal hover:bg-muted">
                  <Checkbox checked={d.trip_ids.includes(t.value as number)} onCheckedChange={v => toggle(t.value as number, !!v)} />
                  <span className="flex-1">{t.label}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">standar {num(t.standard)} L</span>
                </Label>
              ))}
            </div>
          </Field>
          <Field label="Liter di pelabuhan" error={form.errors.port_liters} hint={fromTiba ? `Dari Tiba ${picked.length} ritase` : undefined}>
            <Input type="number" inputMode="decimal" value={fromTiba ? String(portLiters) : d.port_liters} disabled={fromTiba} onChange={e => form.setData('port_liters', e.target.value)} />
          </Field>
          <Field label="Liter dari tangki WSTA" error={form.errors.wsta_liters}><Input type="number" inputMode="decimal" value={d.wsta_liters} onChange={e => form.setData('wsta_liters', e.target.value)} /></Field>
          <Field label="Catatan" className="sm:col-span-2"><Input value={d.note} onChange={e => form.setData('note', e.target.value)} /></Field>
        </form>
        <div className="grid gap-3 rounded-lg border bg-muted/40 p-4 sm:grid-cols-4">
          <div><div className="text-xs text-muted-foreground">Standar</div><div className="text-sm">{num(standard)} L</div></div>
          <div><div className="text-xs text-muted-foreground">Diklaim</div><div className="text-sm">{num(liters)} L</div></div>
          <div><div className="text-xs text-muted-foreground">Selisih</div>
            <div className={cn('text-sm font-semibold', variance !== null && (liters > allowed + 0.0001 ? 'text-red-600' : 'text-emerald-600'))}>
              {variance === null ? '–' : <>{litersOver(liters, standard)} · {pct(variance, 1)}<div className="text-xs font-normal text-muted-foreground">batas {num(allowed, 1)} L</div></>}
            </div></div>
          <div><div className="text-xs text-muted-foreground">Nilai klaim</div><div className="text-sm font-semibold">{rp(amount)}</div></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="claim-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
