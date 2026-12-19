import { NeedsAttention } from '@/components/attention'
import { Change } from '@/components/change'
import { InfoTip } from '@/components/info-tip'
import { Kpi } from '@/components/kpi'
import { StatusPill } from '@/components/status-pill'
import { Link, router } from '@inertiajs/react'
import { ArrowRight, Coins, HandCoins, Landmark, PackageX, Percent, ShoppingBasket, Wrench } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Section } from '@/components/dash-section'
import { Panel } from '@/components/panel'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { type PeriodChoice, PeriodPicker, type ScopeValue } from '@/components/period-picker'
import { FetchedAt } from '@/components/fetched-at'
import AppLayout from '@/layouts/app-layout'
import { jt, num, rp, stamp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { WAITING } from './work-orders/index'
import type { MechanicRow } from './mechanic-status'

type Props = {
  scope: ScopeValue
  periods: PeriodChoice[]
  kpis: {
    open: number; working: number; toHauling: number; sales: number; orders: number; services: number; partSales: number; partMargin: number | null
    credit: number; creditHauling: number; potong: number; lowStock: number; zeroLines: number; zeroSales: number; partCover: number | null
    commission: number | null; net: number | null
  }
  inWorkshop: { id: number; vehicle: string; complaint: string | null; inAt: string; mechanics: string[] }[]
  mechanics: MechanicRow[]
  /** the same totals for an equally long range just before; null for all time */
  compare: { label: string; sales: number; orders: number } | null
  daily: { day: string; hauling: number; outside: number }[]
  top: { id: number; label: string; service: boolean; qty: number; amount: number }[]
}

const Stat = Kpi

const chartConfig = { hauling: { label: 'Ke Hauling', color: '#38bdf8' }, outside: { label: 'Pelanggan luar', color: '#334155' } } satisfies ChartConfig

/** How long a vehicle has been in: hours up to a day, then days; amber after 3 days. */
const stay = (iso: string) => {
  const h = (Date.now() - new Date(iso).getTime()) / 3_600_000
  return { text: h < 1 ? 'baru masuk' : h < 24 ? `${Math.round(h)} jam` : `${Math.floor(h / 24)} hari`, long: h > 72 }
}

export default function Dashboard({ scope, periods, kpis: k, inWorkshop, mechanics, compare, daily, top }: Props) {
  const done = route('workshop.work-orders.index', { tab: 'done' })
  const hauled = daily.reduce((t, d) => t + d.hauling, 0)
  const total = hauled + daily.reduce((t, d) => t + d.outside, 0)
  return (
    <AppLayout title="Dasbor" hideTitle>
      <NeedsAttention issues={k.zeroLines ? [{ title: 'Sparepart terjual tanpa HPP', count: `${num(k.zeroLines)} baris`, note: `${rp(k.zeroSales)} terjual tanpa harga beli di periode ini: margin terlalu tinggi`, href: route('shared.items.index', { flag: 'no_cost' }) }] : []} />
      <Section title="Saat ini" live note="Tidak tergantung periode.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat icon={Wrench} label="Di bengkel sekarang" value={num(k.open)} note={`${k.working} dikerjakan · ${k.open - k.working} menunggu`} tone={k.open - k.working ? 'warn' : undefined} href={route('workshop.board.index')} />
          <Stat icon={HandCoins} label="Piutang belum lunas" value={jt(k.credit + k.potong)} note={`kredit ${rp(k.credit)} · potong ${rp(k.potong)}`} sub={k.creditHauling > 0 ? `${jt(k.creditHauling)} dari Hauling (antarperusahaan)` : undefined} href={route('workshop.receivables.index')} />
          <Stat icon={PackageX} label="Stok di bawah minimum" value={num(k.lowStock)} note="suku cadang, termasuk yang habis / minus" tone={k.lowStock ? 'bad' : undefined} href={route('shared.items.index', { flag: 'low' })} />
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
          <Card className="xl:col-span-3">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Wrench className="size-4" /> Di bengkel sekarang <InfoTip>Urut dari yang paling lama masuk. Lama tinggal berwarna kuning berarti sudah lebih dari 3 hari.</InfoTip></CardTitle>
              <CardAction><Button variant="ghost" size="sm" render={<Link href={route('workshop.board.index')} />}>Papan mekanik <ArrowRight /></Button></CardAction>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader><TableRow>
                  <TableHead className="pl-6">Kendaraan</TableHead><TableHead>Keluhan</TableHead><TableHead>Masuk</TableHead><TableHead className="pr-6">Mekanik</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {inWorkshop.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">Tidak ada kendaraan di bengkel.</TableCell></TableRow>}
                  {inWorkshop.map(w => (
                    <TableRow key={w.id}>
                      <TableCell className="pl-6 font-semibold"><Link href={route('workshop.work-orders.show', w.id)} className="hover:underline">{w.vehicle}</Link></TableCell>
                      <TableCell className="max-w-64 truncate">{w.complaint ?? '–'}</TableCell>
                      <TableCell>{stamp(w.inAt, { year: false })}<div className={cn('text-xs', stay(w.inAt).long ? 'font-medium text-amber-700' : 'text-muted-foreground')}>{stay(w.inAt).text}</div></TableCell>
                      <TableCell className="pr-6">{w.mechanics.length ? w.mechanics.join(', ') : <span className={WAITING}>Menunggu</span>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">Mekanik <InfoTip>Kerja = ditugaskan di work order yang belum selesai. Siap = bebas. Kuning = siap tetapi tidak ditugaskan 3 hari atau lebih.</InfoTip></CardTitle>
              <CardDescription>{mechanics.filter(m => m.status === 'working').length} kerja · {mechanics.filter(m => m.status === 'idle').length} siap</CardDescription>
              <CardAction><Button variant="ghost" size="sm" render={<Link href={route('workshop.board.index')} />}>Papan mekanik <ArrowRight /></Button></CardAction>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableBody>
                  {mechanics.length === 0 && <TableRow><TableCell className="py-8 text-center text-muted-foreground">Belum ada mekanik.</TableCell></TableRow>}
                  {mechanics.map(m => (
                    <TableRow key={m.id}>
                      <TableCell className="pl-6">{m.name}</TableCell>
                      <TableCell className="max-w-44 truncate text-muted-foreground">{m.status === 'working' ? m.detail.split(' · ').slice(1).join(' · ') : m.idleLong ? 'nganggur ≥3 hari' : ''}</TableCell>
                      <TableCell className="pr-6 text-right">
                        <StatusPill style={m.status === 'working' ? ['Kerja', 'bg-sky-100 text-sky-800'] : ['Siap', m.idleLong ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800']} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </Section>

      <Section title="Periode" action={<PeriodPicker value={scope} periods={periods} onPick={q => router.get(location.pathname, q, { preserveScroll: true, preserveState: true })} />}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat icon={ShoppingBasket} label="Penjualan" value={jt(k.sales)} note={`${k.orders} WO · jasa ${rp(k.services)}`} href={done} change={compare && <Change now={k.sales} before={compare.sales} />} />
          <Stat icon={Percent} label="Margin barang" value={k.partMargin === null ? '–' : num(k.partMargin * 100, 1) + '%'}
            note={k.partCover === null ? 'belum ada penjualan barang' : `harga belinya diketahui untuk ${num(k.partCover * 100, 0)}% penjualan barang`} tone={k.partCover !== null && k.partCover < 0.8 ? 'warn' : undefined} />
          <Stat icon={Coins} label="Komisi mekanik" value={k.commission === null ? '–' : jt(k.commission)} note={k.commission === null ? 'pilih satu periode atau satu bulan penuh' : `${k.sales ? num((k.commission / k.sales) * 100, 1) : 0}% dari penjualan`} href={route('workshop.commissions.index')} />
          <Stat icon={Landmark} label="Laba bersih" value={k.net === null ? '–' : jt(k.net)} tone={k.net !== null && k.net < 0 ? 'bad' : undefined}
            note={k.net === null ? 'pilih satu periode atau satu bulan penuh' : 'setelah komisi, gaji dan biaya operasional'} />
        </div>
        {compare && <p className="-mt-1 text-right text-xs text-muted-foreground">Perubahan penjualan dibanding {compare.label}</p>}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
          <Card className="xl:col-span-3">
            <CardHeader>
              <CardTitle>Penjualan per hari</CardTitle>
              <CardDescription>{scope.label} · {total ? `${num((hauled / total) * 100, 0)}% dikerjakan untuk truk Hauling (antarperusahaan)` : 'belum ada pekerjaan selesai'}</CardDescription>
              <CardAction><Button variant="ghost" size="sm" render={<Link href={done} />}>Detail <ArrowRight /></Button></CardAction>
            </CardHeader>
            <CardContent>
              <ChartContainer config={chartConfig} className="h-64 w-full">
                <BarChart data={daily}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={12} />
                  <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={v => num(v / 1e6, 1) + ' jt'} />
                  <ChartTooltip content={<ChartTooltipContent formatter={(v, name) => <>{chartConfig[name as keyof typeof chartConfig].label} <b className="ml-auto tabular-nums">{rp(Number(v))}</b></>} />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="hauling" stackId="s" fill="var(--color-hauling)" />
                  <Bar dataKey="outside" stackId="s" fill="var(--color-outside)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>
          <Panel className="xl:col-span-2" title="Terlaris" href={done} detail="Work order"
            explain="Lima baris barang atau jasa dengan penjualan terbesar di work order selesai periode ini (qty × harga jual).">
            {top.length === 0 ? <p className="py-6 text-center text-muted-foreground">Belum ada work order selesai di rentang ini.</p> : (
              <ul className="grid gap-3">
                {top.map(t => (
                  <li key={t.id} className="grid grid-cols-[minmax(0,1fr)] gap-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate">{t.label}{t.service && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">jasa</span>}</span>
                      <span className="shrink-0 whitespace-nowrap tabular-nums text-muted-foreground">{num(t.qty)}× · <b className="font-medium text-foreground">{jt(t.amount)}</b></span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-sky-400" style={{ width: `${(t.amount / top[0].amount) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </Section>
      <FetchedAt />
    </AppLayout>
  )
}
