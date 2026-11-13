import { num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { type Col, OwnerLayout, ReportTable } from './parts'

type Row = { driver_id: number; driver: string; trips: number; tonnes: number; tonnes_per_trip: number; income: number; wages: number; days: number; occupancy: number; trucks: number; fuel_liters: number; standard_liters: number; fuel_variance: number }

const columns = (tolerance: number): Col<Row>[] => [
  // a full page load: the driver page is Hauling's (same as a truck from Laba per Truk)
  { key: 'driver', label: 'Sopir', className: 'font-medium', cell: r => <a href={route('hauling.drivers.show', { company: 'HL', contact: r.driver_id })} className="text-primary hover:underline">{r.driver}</a> },
  { key: 'trips', label: 'Rit', num: true, total: n => num(n) },
  { key: 'tonnes', label: 'Ton', num: true, total: n => num(n, 1), cell: r => num(r.tonnes, 1) },
  { key: 'tonnes_per_trip', label: 'Ton/rit', num: true, cell: r => num(r.tonnes_per_trip, 2) },
  { key: 'income', label: 'Pendapatan', num: true, total: true, cell: r => rp(r.income) },
  { key: 'wages', label: 'Upah', num: true, total: true, cell: r => rp(r.wages) },
  { key: 'days', label: 'Hari jalan', num: true, cell: r => `${r.days} (${pct(r.occupancy, 0, false)})` },
  { key: 'trucks', label: 'Truk', num: true },
  { key: 'fuel_liters', label: 'Solar (L)', num: true, total: n => num(n), cell: r => num(r.fuel_liters) },
  { key: 'fuel_variance', label: 'Solar vs std', num: true, cell: r => <span className={cn(r.fuel_variance > tolerance && 'font-medium text-amber-600')}>{pct(r.fuel_variance, 1)}</span> },
]

export default function OwnerDrivers({ rows, tolerance }: { rows: Row[]; tolerance: number }) {
  return (
    <OwnerLayout title="Produktivitas Sopir" active="Hauling" description="Ritase selesai per sopir di periode terpilih; okupansi = hari jalan ÷ hari periode, solar dari klaim sopir.">
      <ReportTable cols={columns(tolerance)} rows={rows} search="Cari sopir…" empty="Tidak ada ritase di periode ini." />
    </OwnerLayout>
  )
}
