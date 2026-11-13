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

type Row = { id: number; number: string; period: string; partner: string; trucks: string; profit: number; carried: number; dp: number; deductions: number; net: number; paid: string | null }
type Props = { settlements: Paginated<Row>; filters: Record<string, string>; periods: Option[]; scope: ScopeValue; choices: PeriodChoice[] }

const LEGEND: LegendItem[] = [
  [<Badge variant="outline">Belum dibayar</Badge>, 'Settlement dibuat, uangnya belum diserahkan ke mitra.'],
  [<Badge variant="secondary">Dibayar</Badge>, 'Ditandai dibayar. Salah tekan? Batal dibayar.'],
  [<Badge variant="destructive">Dibawa ke periode berikut</Badge>, 'Bersihnya minus: tidak dibayar, kekurangannya dipotong di settlement berikutnya.'],
]

export default function Settlements({ settlements, filters, periods, scope, choices }: Props) {
  const can = useCan()
  const columns: Column<Row>[] = [
    { key: 'period', label: 'Periode' },
    { key: 'partner', label: 'Mitra', render: s => <Link href={route('hauling.settlements.show', s.id)} className="font-medium hover:underline">{s.partner}</Link> },
    { key: 'trucks', label: 'Truk', className: 'text-muted-foreground' },
    { key: 'profit', label: 'Laba truk', align: 'right', render: s => rp(s.profit) },
    { key: 'carried', label: 'Rugi lalu', align: 'right', render: s => s.carried ? <span className="text-red-600">{rp(s.carried)}</span> : '–' },
    { key: 'dp', label: '− DP', align: 'right', render: s => rp(s.dp) },
    { key: 'deductions', label: '− Potongan', align: 'right', render: s => rp(s.deductions) },
    { key: 'net', label: 'Hasil', align: 'right', sortable: true, render: s => <span className={s.net < 0 ? 'font-semibold text-red-600' : 'font-semibold text-emerald-600'}>{rp(s.net)}</span> },
    { key: 'paid', label: 'Status', legend: LEGEND, render: s => s.paid ? <Badge variant="secondary">Dibayar</Badge> : s.net < 0 ? <Badge variant="destructive">Dibawa ke periode berikut</Badge> : <Badge variant="outline">Belum dibayar</Badge> },
  ]
  return (
    <AppLayout title="Settlement Mitra" active="Periode" description="Laba truk mitra + rugi periode lalu − cicilan DP − potongan. Hasil minus tidak dibayar; dibawa ke settlement berikutnya."
      actions={can('period') && <GenerateButton label="Buat settlement periode" noun="settlement" routeName="hauling.settlements.generate" periods={periods} kantin />}>
      <DataTable rows={settlements} columns={columns} filters={filters} searchPlaceholder="Cari mitra…"
        toolbar={<PeriodFilter scope={scope} periods={choices} filters={filters} modes={['period', 'all']} />}
        actions={s => can('period') && s.net > 0 && <MarkPaid paid={!!s.paid} pay={route('hauling.settlements.pay', s.id)} unpay={route('hauling.settlements.unpay', s.id)} what={`settlement ${s.number}`} net={s.net} />} />
    </AppLayout>
  )
}
