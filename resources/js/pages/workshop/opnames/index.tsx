import { Link } from '@inertiajs/react'
import { Plus } from 'lucide-react'
import { DataTable, type Column } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import type { Paginated } from '@/types'
import { useCan } from '@/lib/can'

type Opname = { id: number; number: string; date: string; countedBy: string | null; lines: number; value: number }

export default function Opnames({ opnames, filters }: { opnames: Paginated<Opname>; filters: { q: string; sort: string | null; dir: string | null } }) {
  const can = useCan()
  const columns: Column<Opname>[] = [
    { key: 'number', label: 'No.', sortable: true, render: o => <Link href={route('workshop.opnames.show', o.id)} className="font-mono text-xs text-primary hover:underline">{o.number}</Link> },
    { key: 'date', label: 'Tanggal', sortable: true, render: o => o.date },
    { key: 'countedBy', label: 'Dihitung oleh', render: o => o.countedBy ?? '–' },
    { key: 'lines', label: 'Barang dihitung', align: 'right', render: o => num(o.lines) },
    { key: 'value', label: 'Nilai penyesuaian', align: 'right', sortable: true, render: o => <span className={o.value < 0 ? 'text-red-600' : undefined}>{rp(o.value)}</span> },
  ]

  return (
    <AppLayout title="Stok Opname" active="Persediaan" description="Hitung fisik suku cadang; selisihnya diposting sebagai penyesuaian stok dengan HPP rata-rata tanggal hitung."
      actions={can('approve') && <Button render={<Link href={route('workshop.opnames.create')} />}><Plus /> Opname baru</Button>}>
      <DataTable rows={opnames} columns={columns} filters={filters} searchPlaceholder="Cari no., penghitung…" empty="Belum ada stok opname." />
    </AppLayout>
  )
}
