import { type PeriodChoice, PeriodFilter, type ScopeValue } from '@/components/period-picker'
import { Link } from '@inertiajs/react'
import { DataTable, type Column } from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { rp } from '@/lib/format'
import type { Option, Paginated } from '@/types'
import { GenerateButton } from '../period-tools'
import { MarkPaid } from '@/components/mark-paid'
import { type LegendItem } from '@/components/status-legend'

type Slip = { id: number; number: string; period: string; driver: string; trips: number; wages: number; advances: number; deductions: number; net: number; paid: string | null }
type Props = { slips: Paginated<Slip>; totals: { wages: number; advances: number; deductions: number; net: number }; filters: Record<string, string>; periods: Option[]; scope: ScopeValue; choices: PeriodChoice[] }

const LEGEND: LegendItem[] = [
  [<Badge variant="outline">Belum dibayar</Badge>, 'Slip dibuat, uangnya belum diserahkan ke sopir. Tandai dibayar setelah diserahkan.'],
  [<Badge variant="secondary">Dibayar</Badge>, 'Ditandai dibayar pada tanggal itu. Salah tekan? Batal dibayar.'],
]

export default function Slips({ slips, totals, filters, periods, scope, choices }: Props) {
  const can = useCan()
  const columns: Column<Slip>[] = [
    { key: 'driver', label: 'Sopir', render: s => <Link href={route('hauling.slips.show', s.id)} className="font-medium hover:underline">{s.driver}</Link> },
    { key: 'trip_count', label: 'Ritase', align: 'right', sortable: true, render: s => s.trips },
    { key: 'wages', label: 'Upah', align: 'right', sortable: true, render: s => rp(s.wages) },
    { key: 'advances', label: '− Uang jalan', align: 'right', render: s => rp(s.advances) },
    { key: 'deductions', label: '− Potongan', align: 'right', render: s => rp(s.deductions) },
    { key: 'net', label: 'Dibayar', align: 'right', sortable: true, render: s => <span className={s.net < 0 ? 'font-semibold text-red-600' : 'font-semibold'}>{rp(s.net)}</span> },
    { key: 'paid', label: 'Status', legend: LEGEND, render: s => s.paid ? <Badge variant="secondary">Dibayar {s.paid}</Badge> : <Badge variant="outline">Belum dibayar</Badge> },
  ]
  return (
    <AppLayout title="Slip Sopir" active="Periode"
      description={<>Upah − uang jalan − potongan (kantin, bengkel, kelebihan solar). Total dibayar: <b className="text-foreground">{rp(totals.net)}</b></>}
      actions={can('period') && <GenerateButton label="Buat slip periode" noun="slip" routeName="hauling.slips.generate" periods={periods} kantin defaultPeriod={filters.period} />}>
      <DataTable rows={slips} columns={columns} filters={filters} searchPlaceholder="Cari sopir…"
        toolbar={<PeriodFilter scope={scope} periods={choices} filters={filters} modes={['period']} />}
        empty="Belum ada slip untuk periode ini. Klik Buat slip periode."
        actions={s => can('period') && s.net > 0 && <MarkPaid paid={!!s.paid} pay={route('hauling.slips.pay', s.id)} unpay={route('hauling.slips.unpay', s.id)} what={`slip ${s.number}`} net={s.net} />} />
    </AppLayout>
  )
}
