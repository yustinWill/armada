import { Link } from '@inertiajs/react'
import { Pencil, Plus } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { ChangeHistory, type HistoryRow } from '@/components/change-history'
import { StatusPill } from '@/components/status-pill'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { num, rp, today } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Option } from '@/types'
import { type Col, ReportTable } from '../../owner/parts'
import { TruckLink } from '../links'
import { TRIP_LEGEND, TRIP_STATUS } from '../trips/index'
import { type Rate, RateForm } from './rate-form'

type Invoice = { id: number; number: string; date: string; period: string | null; amount: number; paid: number; balance: number; due: string; overdue: boolean; status: string }
type Trip = { id: number; number: string; date: string; truckId: number; truck: string; route: string | null; routeId: number; status: keyof typeof TRIP_STATUS; tonnes: number; rate: number; income: number; invoiced: boolean }
type Props = {
  customer: { id: number; code: string; name: string; phone: string | null; note: string | null; label: string }
  rates: Rate[]; invoices: Invoice[]; trips: Trip[]; history: HistoryRow[]; bases: Option[]
}

/** One customer (user, 2026-11-13): who they are, the tarif over time, what they were billed and still owe, their trips, who changed what. */
export default function CustomerShow({ customer: c, rates, invoices, trips, history, bases }: Props) {
  const can = useCan()
  const [editing, setEditing] = useState<Rate | 'new' | null>(null)
  const day = today() // the business day (WITA), not the device's UTC date
  const current = rates.find(r => r.validFrom <= day)
  const owed = invoices.reduce((n, i) => n + Math.max(0, i.balance), 0)
  const overdue = invoices.filter(i => i.overdue).reduce((n, i) => n + i.balance, 0)
  const facts: [string, ReactNode, ReactNode?][] = [
    ['Kode', c.code], ['Telepon', c.phone ?? '–'],
    ['Tarif berlaku', current ? `${rp(current.rate_ton_km)}/ton-km` : 'belum ada', current && `${current.basisLabel} · susut ${num(current.shrink_tolerance_pct * 100, 2)}%`],
    ['Piutang', rp(owed), overdue > 0 ? <span className="text-red-600">{rp(overdue)} lewat jatuh tempo</span> : 'tidak ada yang lewat jatuh tempo'],
    ['Ritase', `${num(trips.filter(t => t.status === 'done').length)} selesai`, `${num(trips.filter(t => t.status === 'done' && !t.invoiced).length)} belum ditagih`],
  ]
  const invoiceCols: Col<Invoice>[] = [
    { key: 'number', label: 'Tagihan', cell: i => <Link href={route('hauling.invoices.show', i.id)} className="font-mono text-xs text-primary hover:underline">{i.number}</Link> },
    { key: 'date', label: 'Tanggal' }, { key: 'period', label: 'Periode', cell: i => i.period ?? '–' },
    { key: 'amount', label: 'Tagihan', num: true, total: true, cell: i => rp(i.amount) },
    { key: 'paid', label: 'Dibayar', num: true, total: true, cell: i => rp(i.paid) },
    { key: 'balance', label: 'Sisa', num: true, total: true, cell: i => <span className={cn(i.balance > 0 && 'font-medium')}>{rp(i.balance)}</span> },
    { key: 'due', label: 'Jatuh tempo', cell: i => <span className={cn(i.overdue && 'text-red-600')}>{i.due}</span> },
    { key: 'status', label: 'Status', cell: i => <Badge variant={i.status === 'Lunas' ? 'secondary' : i.status === 'Lewat jatuh tempo' ? 'destructive' : i.status === 'Sebagian' ? 'default' : 'outline'}>{i.status}</Badge> },
  ]
  const tripCols: Col<Trip>[] = [
    { key: 'number', label: 'Surat tugas', cell: t => <Link href={route('hauling.trips.show', t.id)} className="font-mono text-xs text-primary hover:underline">{t.number}</Link> },
    { key: 'date', label: 'Tanggal' },
    { key: 'truck', label: 'Truk', cell: t => <TruckLink id={t.truckId} code={t.truck} /> },
    { key: 'route', label: 'Rute', cell: t => t.route ? <Link href={route('hauling.routes.show', t.routeId)} className="hover:underline">{t.route}</Link> : '–' },
    { key: 'tonnes', label: 'Ton', num: true, total: n => num(n, 1), cell: t => num(t.tonnes, 2) },
    { key: 'rate', label: 'Tarif', num: true, cell: t => rp(t.rate) },
    { key: 'income', label: 'Pendapatan', num: true, total: true, cell: t => rp(t.income) },
    { key: 'invoiced', label: 'Ditagih', cell: t => t.status !== 'done' ? '–' : t.invoiced ? 'sudah' : <span className="text-amber-700 dark:text-amber-300">belum</span> },
    { key: 'status', label: 'Status', legend: TRIP_LEGEND, cell: t => <StatusPill style={TRIP_STATUS[t.status]} /> },
  ]
  return (
    <AppLayout title={c.name} active="Master" description="Pelanggan Hauling">
      <Card className="px-5 py-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-flow-col lg:auto-cols-max lg:grid-cols-none lg:gap-x-12">
          {facts.map(([label, value, sub]) => (
            <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd>{sub && <dd className="text-xs text-muted-foreground">{sub}</dd>}</div>
          ))}
        </dl>
      </Card>

      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="border-b py-4"><CardTitle>Tarif</CardTitle>
          {can('masters') && <CardAction><Button size="sm" variant="outline" onClick={() => setEditing('new')}><Plus /> Tarif baru</Button></CardAction>}
        </CardHeader>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Berlaku mulai</TableHead><TableHead className="text-right">Rp/ton-km</TableHead><TableHead>Berat ditagih</TableHead><TableHead className="text-right">Toleransi susut</TableHead><TableHead className="pr-4" />
          </TableRow></TableHeader>
          <TableBody>
            {rates.length === 0 && <TableRow><TableCell colSpan={5} className="py-6 text-center text-muted-foreground">Belum ada tarif: surat tugas untuk pelanggan ini belum bisa dibuat.</TableCell></TableRow>}
            {rates.map(r => (
              <TableRow key={r.id}>
                <TableCell className="pl-4">{r.validFromLabel}{r === current && <Badge variant="secondary" className="ml-2">berlaku</Badge>}{r.validFrom > day && <Badge variant="outline" className="ml-2">akan datang</Badge>}</TableCell>
                <TableCell className="text-right tabular-nums">{rp(r.rate_ton_km)}</TableCell><TableCell>{r.basisLabel}</TableCell>
                <TableCell className="text-right tabular-nums">{num(r.shrink_tolerance_pct * 100, 2)}%</TableCell>
                <TableCell className="pr-4 text-right">{can('masters') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(r)}><Pencil /></Button>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <section className="grid gap-2">
        <h2 className="text-lg font-semibold">Tagihan</h2>
        <ReportTable rows={invoices} cols={invoiceCols} search="Cari tagihan, periode…" empty="Belum ada tagihan." />
      </section>

      <section className="grid gap-2">
        <h2 className="text-lg font-semibold">Ritase</h2>
        <p className="-mt-1 text-sm text-muted-foreground">300 terakhir, terbaru di atas; tarif tiap surat tugas diambil saat terbit.</p>
        <ReportTable rows={trips} cols={tripCols} search="Cari surat tugas, truk, rute…" empty="Belum ada ritase." />
      </section>

      <ChangeHistory rows={history} what="pelanggan dan tarifnya" />
      {editing && <RateForm rate={editing === 'new' ? null : editing} bases={bases} customerId={c.id} onClose={() => setEditing(null)} />}
    </AppLayout>
  )
}
