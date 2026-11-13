import { Link } from '@inertiajs/react'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { ChangeHistory, type HistoryRow } from '@/components/change-history'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { num, rp } from '@/lib/format'
import type { Option } from '@/types'
import { type Col, ReportTable } from '../../owner/parts'
import { DriverLink, TruckLink } from '../links'
import { TRIP_LEGEND, TRIP_STATUS } from '../trips/index'
import { type Route, RouteForm } from './routes'

type ByTruck = { id: number; code: string; trips: number; tonnes: number; income: number; wages: number; last: string }
type Trip = { id: number; number: string; date: string; truckId: number; truck: string; driverId: number | null; driver: string | null; status: keyof typeof TRIP_STATUS; tonnes: number; income: number; wage: number }
type Props = {
  route: Route & { origin: { id: number; name: string }; destination: { id: number; name: string } }
  byTruck: ByTruck[]
  trips: Trip[]
  history: HistoryRow[]
  options: { trucks: Option[]; places: (Option & { kind: string })[] }
}

/** Rute detail (user, 2026-11-13): its terms, which trucks run it, every trip on it, and who changed it. */
export default function RouteShow({ route: r, byTruck, trips, history, options }: Props) {
  const can = useCan()
  const [editing, setEditing] = useState(false)
  const facts: [string, React.ReactNode, React.ReactNode?][] = [
    ['Dari', <Link href={route('hauling.places.show', r.origin.id)} className="text-primary hover:underline">{r.origin.name}</Link>],
    ['Ke', <Link href={route('hauling.places.show', r.destination.id)} className="text-primary hover:underline">{r.destination.name}</Link>],
    ['Jarak', `${num(r.km)} km`],
    ['Standar solar', `${num(r.standard_liters)} L`, `${num(r.km ? r.standard_liters / r.km : 0, 2)} L/km`],
    ['Upah standar', rp(r.default_wage), r.wages.length ? `${r.wages.length} truk punya upah sendiri` : undefined],
  ]
  const truckCols: Col<ByTruck>[] = [
    { key: 'code', label: 'Truk', cell: t => <TruckLink id={t.id} code={t.code} /> },
    { key: 'trips', label: 'Ritase', num: true, total: n => num(n), cell: t => num(t.trips) },
    { key: 'tonnes', label: 'Ton', num: true, total: n => num(n, 1), cell: t => num(t.tonnes, 1) },
    { key: 'income', label: 'Pendapatan', num: true, total: true, cell: t => rp(t.income) },
    { key: 'wages', label: 'Upah sopir', num: true, total: true, cell: t => rp(t.wages) },
    { key: 'last', label: 'Terakhir' },
  ]
  const tripCols: Col<Trip>[] = [
    { key: 'number', label: 'Surat tugas', cell: t => <Link href={route('hauling.trips.show', t.id)} className="font-mono text-xs text-primary hover:underline">{t.number}</Link> },
    { key: 'date', label: 'Tanggal' },
    { key: 'truck', label: 'Truk', cell: t => <TruckLink id={t.truckId} code={t.truck} /> },
    { key: 'driver', label: 'Sopir', cell: t => <DriverLink id={t.driverId} name={t.driver} /> },
    { key: 'tonnes', label: 'Ton', num: true, total: n => num(n, 1), cell: t => num(t.tonnes, 2) },
    { key: 'income', label: 'Pendapatan', num: true, total: true, cell: t => rp(t.income) },
    { key: 'wage', label: 'Upah', num: true, total: true, cell: t => rp(t.wage) },
    { key: 'status', label: 'Status', legend: TRIP_LEGEND, cell: t => <StatusPill style={TRIP_STATUS[t.status]} /> },
  ]
  return (
    <AppLayout title={`Rute ${r.code}`} active="Master" description={r.way}
      actions={can('masters') && <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Ubah rute</Button>}>
      <Card className="px-5 py-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-flow-col lg:auto-cols-max lg:grid-cols-none lg:gap-x-12">
          {facts.map(([label, value, sub]) => (
            <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd>{sub && <dd className="text-xs text-muted-foreground">{sub}</dd>}</div>
          ))}
        </dl>
      </Card>

      <section className="grid gap-2">
        <h2 className="text-lg font-semibold">Truk di rute ini</h2>
        <ReportTable rows={byTruck} cols={truckCols} search="Cari truk…" empty="Belum ada ritase selesai di rute ini." />
      </section>

      <section className="grid gap-2">
        <h2 className="text-lg font-semibold">Ritase</h2>
        <p className="-mt-1 text-sm text-muted-foreground">300 terakhir, terbaru di atas; yang batal tidak ikut.</p>
        <ReportTable rows={trips} cols={tripCols} search="Cari surat tugas, truk, sopir…" empty="Belum ada ritase." />
      </section>

      <ChangeHistory rows={history} what="rute ini" />
      {editing && <RouteForm route={r} options={options} onClose={() => setEditing(false)} />}
    </AppLayout>
  )
}
