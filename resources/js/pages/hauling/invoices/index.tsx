import { Link, router } from '@inertiajs/react'
import { DataTable, type Column } from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { jt, rp } from '@/lib/format'
import type { Option, Paginated } from '@/types'
import { GenerateButton } from '../period-tools'

type Invoice = { id: number; number: string; date: string; customer: string; period: string | null; amount: number; paid: number; balance: number; due: string; overdue: boolean; status: string }
type Props = { invoices: Paginated<Invoice>; totals: { receivable: number; overdue: number }; filters: Record<string, string>; periods: Option[] }

const TONE: Record<string, 'secondary' | 'destructive' | 'outline' | 'default'> = { Lunas: 'secondary', Sebagian: 'default', 'Belum dibayar': 'outline', 'Lewat jatuh tempo': 'destructive' }

export default function Invoices({ invoices, totals, filters, periods }: Props) {
  const can = useCan()
  const columns: Column<Invoice>[] = [
    { key: 'number', label: 'No.', render: i => <Link href={route('hauling.invoices.show', i.id)} className="font-mono text-xs hover:underline">{i.number}</Link> },
    { key: 'date', label: 'Tanggal', sortable: true },
    { key: 'customer', label: 'Pelanggan', render: i => <Link href={route('hauling.invoices.show', i.id)} className="font-medium hover:underline">{i.customer}</Link> },
    { key: 'period', label: 'Periode', className: 'text-muted-foreground' },
    { key: 'amount', label: 'Tagihan', align: 'right', sortable: true, render: i => rp(i.amount) },
    { key: 'paid', label: 'Dibayar', align: 'right', render: i => rp(i.paid) },
    { key: 'balance', label: 'Sisa', align: 'right', render: i => <span className={i.balance > 0 ? 'font-semibold text-red-600' : ''}>{rp(i.balance)}</span> },
    { key: 'due_on', label: 'Jatuh tempo', sortable: true, render: i => <span className={i.overdue ? 'text-red-600' : ''}>{i.due}</span> },
    { key: 'status', label: 'Status', render: i => <Badge variant={TONE[i.status]}>{i.status}</Badge> },
  ]
  return (
    <AppLayout title="Tagihan Pelanggan" active="Periode"
      description={<>Piutang: <b className="text-foreground">{jt(totals.receivable)}</b>{totals.overdue > 0 && <>, lewat jatuh tempo <b className="text-red-600">{jt(totals.overdue)}</b></>}</>}
      actions={can('period') && <GenerateButton label="Buat tagihan periode" noun="tagihan" routeName="hauling.invoices.generate" periods={periods} />}>
      <DataTable rows={invoices} columns={columns} filters={filters} searchPlaceholder="Cari no., pelanggan…"
        toolbar={<Tabs value={filters.status} onValueChange={v => router.get(location.pathname, { ...filters, status: String(v), page: undefined }, { preserveState: true, replace: true })}>
          <TabsList><TabsTrigger value="open">Belum lunas</TabsTrigger><TabsTrigger value="all">Semua</TabsTrigger></TabsList>
        </Tabs>} />
    </AppLayout>
  )
}
