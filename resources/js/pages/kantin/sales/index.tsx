import { Link, router } from '@inertiajs/react'
import { Ban, Calculator } from 'lucide-react'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import type { Paginated } from '@/types'
import { SALE_LEGEND, statusClass, VoidDialog, type SaleRow } from '../parts'
import { useCan } from '@/lib/can'

type Props = {
  sales: Paginated<SaleRow>
  sum: number
  counts: { open: number }
  filters: { tab: string; q?: string; from?: string; until?: string; sort?: string; dir?: string }
}

export default function Sales({ sales, sum, counts, filters }: Props) {
  const can = useCan()
  const [voiding, setVoiding] = useState<SaleRow | null>(null)
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })

  const columns: Column<SaleRow>[] = [
    { key: 'number', label: 'No.', sortable: true, render: s => <Link href={route('kantin.sales.show', s.id)} className="font-mono text-xs underline-offset-2 hover:underline">{s.number}</Link> },
    { key: 'date', label: 'Tanggal', sortable: true, render: s => s.dateLabel },
    { key: 'buyer', label: 'Pembeli', render: s => s.buyer ?? <span className="text-muted-foreground">Umum</span> },
    { key: 'items', label: 'Barang', className: 'max-w-md truncate text-muted-foreground' },
    { key: 'status', label: 'Bayar', legend: SALE_LEGEND, render: s => <span className={statusClass(s.payment)}>{s.status}</span> },
    { key: 'total', label: 'Total', align: 'right', sortable: true, render: s => <span className="font-medium">{rp(s.total)}</span> },
  ]

  return (
    <AppLayout
      title="Penjualan"
      active="Harian"
      description={<>Semua nota dari Kasir. Nota tidak diubah: batalkan lalu input ulang. Total terpilih <b className="text-foreground tabular-nums">{rp(sum)}</b>.</>}
      actions={can('kasir') && <Button render={<Link href={route('kantin.kasir.index')} />}><Calculator /> Buka Kasir</Button>}
    >
      <DataTable
        rows={sales}
        columns={columns}
        filters={filters}
        searchPlaceholder="Cari no., pembeli…"
        toolbar={<>
          <Tabs value={filters.tab} onValueChange={v => reload({ tab: String(v) })}>
            <TabsList>
              <TabsTrigger value="all">Semua</TabsTrigger>
              <TabsTrigger value="cash">Tunai</TabsTrigger>
              <TabsTrigger value="credit">Kredit</TabsTrigger>
              <TabsTrigger value="open">Belum dibayar <Badge variant="secondary" className="ml-1 tabular-nums">{num(counts.open)}</Badge></TabsTrigger>
              <TabsTrigger value="potong">Dipotong gaji</TabsTrigger>
            </TabsList>
          </Tabs>
          <Input type="date" aria-label="Dari tanggal" className="w-40" value={filters.from ?? ''} onChange={e => reload({ from: e.target.value || undefined })} />
          <span className="text-sm text-muted-foreground">s/d</span>
          <Input type="date" aria-label="Sampai tanggal" className="w-40" value={filters.until ?? ''} onChange={e => reload({ until: e.target.value || undefined })} />
        </>}
        actions={s => can('approve') && <Button size="icon-sm" variant="ghost" aria-label="Batalkan" className="text-destructive" onClick={() => setVoiding(s)}><Ban /></Button>}
      />
      <VoidDialog sale={voiding} onClose={() => setVoiding(null)} />
    </AppLayout>
  )
}
