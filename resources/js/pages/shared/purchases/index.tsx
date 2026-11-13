import { Link, router } from '@inertiajs/react'
import { Pencil, Plus } from 'lucide-react'
import { DataTable, type Column } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AppLayout from '@/layouts/app-layout'
import { rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Paginated } from '@/types'
import { useCan } from '@/lib/can'
import { type LegendItem } from '@/components/status-legend'

type Purchase = {
  id: number; number: string; date: string; supplier: string; supplierInvoice: string | null
  payment: string; dueOn: string | null; overdue: boolean; total: number
}
type Props = {
  purchases: Paginated<Purchase>
  total: number
  filters: { payment: string | null; q: string; sort: string | null; dir: string | null }
  payments: Record<string, string>
}

export const PAYMENT_TONE: Record<string, string> = {
  cash: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  credit: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
}

const PAYMENT_LEGEND: LegendItem[] = [
  [<span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', PAYMENT_TONE.cash)}>Tunai</span>, 'Dibayar saat beli.'],
  [<span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', PAYMENT_TONE.credit)}>Kredit</span>, 'Masuk Hutang sampai dibayar.'],
]

export default function Purchases({ purchases, total, filters, payments }: Props) {
  const can = useCan()
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })

  const columns: Column<Purchase>[] = [
    { key: 'number', label: 'No.', sortable: true, render: p => <Link href={route('shared.purchases.show', p.id)} className="font-mono text-xs underline-offset-2 hover:underline">{p.number}</Link> },
    { key: 'date', label: 'Tanggal', sortable: true },
    { key: 'supplier', label: 'Pemasok', render: p => <span className="font-medium">{p.supplier}</span> },
    { key: 'supplierInvoice', label: 'Faktur pemasok', className: 'text-muted-foreground' },
    { key: 'payment', label: 'Bayar', legend: PAYMENT_LEGEND, render: p => <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', PAYMENT_TONE[p.payment])}>{payments[p.payment] ?? p.payment}</span> },
    { key: 'dueOn', label: 'Jatuh tempo', render: p => <span className={cn(p.overdue && 'font-medium text-destructive')}>{p.dueOn ?? '–'}</span> },
    { key: 'total', label: 'Total', align: 'right', sortable: true, render: p => <span className="font-medium">{rp(p.total)}</span> },
  ]

  return (
    <AppLayout title="Pembelian" active="Persediaan" description={<>Simpan pembelian = stok masuk pada harga beli. Total yang tampil <b className="text-foreground">{rp(total)}</b>.</>}
      actions={can('entry') && <Button render={<Link href={route('shared.purchases.create')} />}><Plus /> Catat pembelian</Button>}>
      <DataTable
        rows={purchases}
        columns={columns}
        filters={filters}
        searchPlaceholder="Cari no., faktur, pemasok…"
        toolbar={
          <Tabs value={filters.payment ?? ''} onValueChange={v => reload({ payment: String(v) || undefined })}>
            <TabsList>
              <TabsTrigger value="">Semua</TabsTrigger>
              {Object.entries(payments).map(([value, label]) => <TabsTrigger key={value} value={value}>{label}</TabsTrigger>)}
            </TabsList>
          </Tabs>
        }
        actions={p => can('entry') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" render={<Link href={route('shared.purchases.edit', p.id)} />}><Pencil /></Button>}
      />
    </AppLayout>
  )
}
