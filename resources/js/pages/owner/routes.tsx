import { num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { type Col, OwnerLayout, ReportTable } from './parts'

type Row = { route: string; km: number; trips: number; tonnes: number; tonnes_per_trip: number; income: number; wages: number; trucks: number; fuel_liters: number; standard_liters: number; fuel_variance: number }

const columns = (tolerance: number): Col<Row>[] => [
  { key: 'route', label: 'Rute', className: 'font-medium' },
  { key: 'km', label: 'Km', num: true, cell: r => num(r.km, 1) },
  { key: 'trips', label: 'Rit', num: true, total: n => num(n) },
  { key: 'tonnes', label: 'Ton', num: true, total: n => num(n, 1), cell: r => num(r.tonnes, 1) },
  { key: 'tonnes_per_trip', label: 'Ton/rit', num: true, cell: r => num(r.tonnes_per_trip, 2) },
  { key: 'income', label: 'Pendapatan', num: true, total: true, cell: r => rp(r.income) },
  { key: 'per_trip', label: 'Pendapatan/rit', num: true, cell: r => rp(r.income / r.trips) },
  { key: 'wages', label: 'Upah', num: true, total: true, cell: r => rp(r.wages) },
  { key: 'trucks', label: 'Truk', num: true },
  { key: 'standard_liters', label: 'Solar std (L)', num: true, total: n => num(n), cell: r => num(r.standard_liters) },
  { key: 'fuel_variance', label: 'Solar vs std', num: true, cell: r => <span className={cn(r.fuel_variance > tolerance && 'font-medium text-amber-600')}>{pct(r.fuel_variance, 1)}</span> },
]

export default function OwnerRoutes({ rows, tolerance }: { rows: Row[]; tolerance: number }) {
  return (
    <OwnerLayout title="Rute" active="Hauling" description="Ritase selesai per rute di periode terpilih; solar per rute = tiap klaim dibagi ke ritasenya menurut liter standar.">
      <ReportTable cols={columns(tolerance)} rows={rows} search="Cari rute…" empty="Tidak ada ritase di periode ini." />
    </OwnerLayout>
  )
}
