import { Link, router } from '@inertiajs/react'
import { CheckCircle2, Eye, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AppLayout from '@/layouts/app-layout'
import { num, rp, stamp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Paginated } from '@/types'
import { useCan } from '@/lib/can'
import { type LegendItem } from '@/components/status-legend'

type WorkOrder = {
  id: number; number: string; inAt: string; out: string | null; vehicle: string; complaint: string | null
  billTo: string; billing: string | null; mechanics: string[]; payment: 'cash' | 'credit' | 'potong'; total: number
}
type Props = {
  workOrders: Paginated<WorkOrder>
  counts: { open: number; done: number }
  filters: { tab: string; payment: string | null; q: string; sort: string | null; dir: string | null }
  payments: Record<string, string>
}

export const PAYMENT_TONE = {
  cash: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  credit: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
  potong: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
} as const
export const WAITING = 'rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'

const PAYMENT_LEGEND: LegendItem[] = [
  [<span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', PAYMENT_TONE.cash)}>Tunai</span>, 'Dibayar saat kendaraan keluar.'],
  [<span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', PAYMENT_TONE.credit)}>Kredit</span>, 'Ditagih ke pemilik; masuk Piutang, jatuh tempo 30 hari.'],
  [<span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', PAYMENT_TONE.potong)}>Potong</span>, 'Dipotong dari slip, settlement, komisi atau gaji orangnya saat pembayaran periode dibuat.'],
]

export default function WorkOrders({ workOrders, counts, filters, payments }: Props) {
  const can = useCan()
  const [finishing, setFinishing] = useState<WorkOrder | null>(null)
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })

  const columns: Column<WorkOrder>[] = [
    { key: 'number', label: 'No.', sortable: true, render: w => <Link href={route('workshop.work-orders.show', w.id)} className="font-mono text-xs text-primary hover:underline">{w.number}</Link> },
    { key: 'in_at', label: 'Masuk', sortable: true, render: w => stamp(w.inAt, { year: false }) },
    { key: 'date', label: 'Keluar · mekanik', sortable: true, render: w => <>{w.out ?? <span className={WAITING}>Di bengkel</span>}<div className="max-w-40 text-xs whitespace-normal text-muted-foreground">{w.mechanics.length ? w.mechanics.join(', ') : w.out ? '' : <span className="whitespace-nowrap text-amber-700 dark:text-amber-400">menunggu mekanik</span>}</div></> },
    {
      key: 'vehicle', label: 'Kendaraan',
      render: w => <div><div className="font-semibold">{w.vehicle}</div>{w.complaint && <div className="max-w-56 truncate text-xs text-muted-foreground">{w.complaint}</div>}</div>,
    },
    { key: 'billTo', label: 'Ditagih ke', className: 'max-w-40 whitespace-normal', render: w => <div><div>{w.billTo}</div>{w.billing && <div className="text-xs text-muted-foreground">{w.billing}</div>}</div> },
    { key: 'total', label: 'Total', align: 'right', sortable: true, legend: PAYMENT_LEGEND, render: w => <><span className="font-medium">{rp(w.total)}</span><div className="mt-0.5"><span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', PAYMENT_TONE[w.payment])}>{payments[w.payment]}</span></div></> },
  ]

  return (
    <AppLayout
      title="Work Order"
      active="Harian"
      description="Kendaraan masuk, barang dan jasa dicatat; saat keluar stok berkurang dan faktur diposting."
      actions={can('entry') && <Button render={<Link href={route('workshop.work-orders.create')} />}><Plus /> Kendaraan masuk</Button>}
    >
      <DataTable
        rows={workOrders}
        columns={columns}
        filters={filters}
        searchPlaceholder="Cari no., kendaraan, pelanggan…"
        toolbar={<>
          <Tabs value={filters.tab} onValueChange={v => reload({ tab: String(v) })}>
            <TabsList>
              <TabsTrigger value="open">Di bengkel <Badge variant="secondary" className="ml-1 tabular-nums">{num(counts.open)}</Badge></TabsTrigger>
              <TabsTrigger value="done">Selesai</TabsTrigger>
              <TabsTrigger value="all">Semua</TabsTrigger>
            </TabsList>
          </Tabs>
          <Select items={[{ value: '', label: 'Semua pembayaran' }, ...Object.entries(payments).map(([value, label]) => ({ value, label }))]}
            value={filters.payment ?? ''} onValueChange={v => reload({ payment: String(v) || undefined })}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">Semua pembayaran</SelectItem>
              {Object.entries(payments).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        </>}
        empty={filters.tab === 'open' ? 'Tidak ada kendaraan di bengkel.' : undefined}
        actions={w => <>
          {can('entry') && !w.out && <Button size="sm" variant="outline" onClick={() => setFinishing(w)}><CheckCircle2 /> Selesai</Button>}
          <Button size="icon-sm" variant="ghost" aria-label="Lihat" render={<Link href={route('workshop.work-orders.show', w.id)} />}><Eye /></Button>
          {can('entry') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" render={<Link href={route('workshop.work-orders.edit', w.id)} />}><Pencil /></Button>}
        </>}
      />
      <FinishDialog workOrder={finishing} onClose={() => setFinishing(null)} />
    </AppLayout>
  )
}

/** Confirm the vehicle leaves now; shared with the detail page. */
export function FinishDialog({ workOrder, onClose }: { workOrder: { id: number; number: string; vehicle: string } | null; onClose: () => void }) {
  return (
    <Dialog open={!!workOrder} onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{workOrder?.vehicle} keluar sekarang?</DialogTitle>
          <DialogDescription>{workOrder?.number}: stok barang keluar dengan HPP rata-rata dan faktur diposting.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Tidak</Button>
          <Button onClick={() => router.post(route('workshop.work-orders.finish', workOrder!.id), {}, { preserveScroll: true, onSuccess: onClose })}><CheckCircle2 /> Ya, selesai</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
