import { jt, num, pct, rp } from '@/lib/format'
import { type Col, OwnerLayout, ReportTable, Stat } from './parts'

type Summary = {
  period: string; orders: number; sales: number; parts: number; services: number; hpp: number; margin: number; commission: number
  toHauling: number; zeroLines: number; zeroSales: number; open: number
}
type Mechanic = { id: number; mechanic: string; service_lines: number; days: number; occupancy: number; share: number; deductions: number; net: number; posted: boolean; paid: boolean }
type Props = { summary: Summary | null; byPeriod: ({ code: string; label: string } & Partial<Summary>)[]; mechanics: Mechanic[] }

const money = <T,>(key: keyof T & string, label: string): Col<T> => ({ key, label, num: true, total: true, cell: r => rp((r[key] as number) ?? 0) })

export default function OwnerWorkshop({ summary: s, byPeriod, mechanics }: Props) {
  const periodCols: Col<Props['byPeriod'][number]>[] = [
    { key: 'label', label: 'Periode', className: 'font-medium' },
    { key: 'orders', label: 'WO selesai', num: true, total: n => num(n) },
    money('parts', 'Sparepart'), money('services', 'Jasa'), money('hpp', 'HPP'), money('margin', 'Margin'), money('commission', 'Komisi'), money('toHauling', 'Ke Hauling'),
  ]
  const mechCols: Col<Mechanic>[] = [
    { key: 'mechanic', label: 'Mekanik', className: 'font-medium' },
    { key: 'service_lines', label: 'Baris jasa', num: true, total: n => num(n) },
    { key: 'days', label: 'Hari kerja', num: true, cell: r => `${r.days} (${pct(r.occupancy, 0, false)})` },
    money('share', 'Komisi'), money('deductions', 'Potong'), money('net', 'Bersih'),
    { key: 'status', label: 'Status', legend: [['Belum diposting', 'Komisi periode ini belum diposting.'], ['Diposting', 'Diposting, belum dibayar ke mekanik.'], ['Dibayar', 'Sudah dibayar.']], cell: r => (r.paid ? 'Dibayar' : r.posted ? 'Diposting' : 'Belum diposting') },
  ]

  return (
    <OwnerLayout title="Bengkel" active="Bengkel & Kantin" description="Bengkel WSTA: work order selesai di periode terpilih, HPP sparepart rata-rata bergerak, komisi mekanik.">
      {s ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Penjualan" value={jt(s.sales)} href={route('workshop.work-orders.index', { company: 'WS', tab: 'done' })} note={`${s.orders} WO · sparepart ${jt(s.parts)} · jasa ${jt(s.services)}`} />
          <Stat label="Margin" value={jt(s.margin)} href={route('shared.items.index', { company: 'WS' })} note={s.zeroLines ? `${s.zeroLines} baris sparepart (${rp(s.zeroSales)}) tanpa HPP` : 'penjualan − HPP'} tone={s.zeroLines ? 'warn' : undefined} />
          <Stat label="Komisi mekanik" value={jt(s.commission)} href={route('workshop.commissions.index', { company: 'WS' })} note="bagian mekanik dari jasa + rekap sebelum sistem" />
          <Stat label="Ke Hauling" value={jt(s.toHauling)} href={route('hauling.expenses.index', { company: 'HL' })} note={`${s.sales ? pct(s.toHauling / s.sales, 0, false) : '–'} dari penjualan · ${s.open} kendaraan masih di bengkel`} />
        </div>
      ) : <p className="text-muted-foreground">Bengkel belum punya periode ini.</p>}

      <ReportTable cols={periodCols} rows={byPeriod} search="Cari periode…" />
      <div>
        <h2 className="text-lg font-semibold">Komisi mekanik · {s?.period ?? '–'}</h2>
        <p className="text-sm text-muted-foreground">Potong terbuka mekanik dinetto saat komisinya diposting.</p>
      </div>
      <ReportTable cols={mechCols} rows={mechanics} search="Cari mekanik…" empty="Belum ada pekerjaan mekanik di periode ini." />
    </OwnerLayout>
  )
}
