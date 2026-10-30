import { router } from '@inertiajs/react'
import { Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Paginated } from '@/types'
import { WAITING } from '../work-orders/index'
import { VehicleForm, type OwnerOptions, type VehicleRow } from './vehicle-form'
import { useCan } from '@/lib/can'

type Vehicle = VehicleRow & { billTo: string; billing: string | null; inWorkshop: boolean; workOrders: number; spend: number }
type Props = {
  vehicles: Paginated<Vehicle>
  filters: { type: string | null; q: string; sort: string | null; dir: string | null }
  options: OwnerOptions
}

export default function Vehicles({ vehicles, filters, options }: Props) {
  const can = useCan()
  const [editing, setEditing] = useState<Vehicle | 'new' | null>(null)
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })

  const columns: Column<Vehicle>[] = [
    { key: 'code', label: 'Kendaraan', sortable: true, render: v => <span className="font-semibold">{v.code}</span> },
    {
      key: 'type', label: 'Jenis',
      render: v => <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', v.type === 'internal' ? 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300' : 'bg-muted text-muted-foreground')}>{options.types[v.type]}</span>,
    },
    { key: 'billTo', label: 'Ditagih ke', render: v => <div><div>{v.billTo}</div>{v.billing && <div className="text-xs text-muted-foreground">{v.billing}</div>}</div> },
    { key: 'inWorkshop', label: 'Sekarang', render: v => (v.inWorkshop ? <span className={WAITING}>Di bengkel</span> : '–') },
    { key: 'work_orders_count', label: 'WO', align: 'right', sortable: true, render: v => num(v.workOrders) },
    { key: 'spend', label: 'Total WO', align: 'right', sortable: true, render: v => rp(v.spend) },
  ]

  return (
    <AppLayout title="Kendaraan" active="Master" description="Internal = truk Armada Hauling (sendiri atau milik mitra); eksternal dan franchise = pelanggan luar."
      actions={can('entry') && <Button onClick={() => setEditing('new')}><Plus /> Tambah kendaraan</Button>}>
      <DataTable
        rows={vehicles}
        columns={columns}
        filters={filters}
        searchPlaceholder="Cari plat, pemilik…"
        toolbar={
          <Tabs value={filters.type ?? ''} onValueChange={v => reload({ type: String(v) || undefined })}>
            <TabsList>
              <TabsTrigger value="">Semua</TabsTrigger>
              {Object.entries(options.types).map(([value, label]) => <TabsTrigger key={value} value={value}>{label}</TabsTrigger>)}
            </TabsList>
          </Tabs>
        }
        actions={v => can('entry') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(v)}><Pencil /></Button>}
      />
      {editing && <VehicleForm vehicle={editing === 'new' ? null : editing} options={options} onClose={() => setEditing(null)} />}
    </AppLayout>
  )
}
