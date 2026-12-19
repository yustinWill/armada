import { Change } from '@/components/change'
import { Kpi } from '@/components/kpi'
import { Link, router } from '@inertiajs/react'
import { ArrowRight, Calculator, Clock, Landmark, Percent, Receipt, ShoppingBasket } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { InfoTip } from '@/components/info-tip'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Section } from '@/components/dash-section'
import { Panel } from '@/components/panel'
import { type PeriodChoice, PeriodPicker, type ScopeValue } from '@/components/period-picker'
import { FetchedAt } from '@/components/fetched-at'
import AppLayout from '@/layouts/app-layout'
import { clock, jt, num, rp, zoneName } from '@/lib/format'
import { cn } from '@/lib/utils'
import { type Overpriced, PriceNotice, statusClass, type Payment, type SaleRow, useItemsHref } from './parts'
import { useCan } from '@/lib/can'

type Total = { days: number; count: number; amount: number; hpp: number; margin: number }
type Props = {
  scope: ScopeValue
  periods: PeriodChoice[]
  sum: Total
  top: { id: number; label: string; qty: number; amount: number }[]
  pay: { key: Payment; label: string; count: number; amount: number }[]
  /** the cashier's notes in the span: only they carry items and a payment */
  noted: number
  costs: { operating: number; net: number | null }
  /** the same totals for an equally long range just before; null for all time */
  compare: { label: string; amount: number; margin: number; count: number } | null
  daily: { date: string; day: string; amount: number; margin: number }[]
  owing: { people: number; credit: number; top: { id: number; label: string; credit: number }[] }
  lowStock: { id: number; label: string; onHand: number }[]
  overpriced: Overpriced[]
  shift: { date: string; from: string; to: string; rows: (SaleRow & { at: string })[]; byPayment: Record<Payment, { label: string; count: number; amount: number }> }
}

/** The notes rung on one day between two clock times (a cashier's shift), totalled per payment for the hand-over. */
function Shift({ shift: s }: { shift: Props['shift'] }) {
  const reload = (p: Partial<Record<'tanggal' | 'dari' | 'sampai', string>>) =>
    router.get(location.pathname, { tanggal: s.date, dari: s.from, sampai: s.to, ...p }, { only: ['shift'], preserveState: true, preserveScroll: true, replace: true })
  const total = Object.values(s.byPayment).reduce((t, p) => t + p.amount, 0)

  return (
    <Card className="gap-0 py-0">
      <CardHeader className="border-b py-4">
        <CardTitle className="flex items-center gap-2">Transaksi <InfoTip>Nota yang dicatat kasir pada tanggal dan jam yang dipilih, misalnya satu giliran jaga, dengan jumlahnya per cara bayar untuk serah terima kas.</InfoTip></CardTitle>
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Input type="date" aria-label="Tanggal" value={s.date} onChange={e => e.target.value && reload({ tanggal: e.target.value })} className="w-40" />
          <Clock className="ml-1 size-4 text-muted-foreground" />
          <Input type="time" aria-label="Dari jam" value={s.from} onChange={e => e.target.value && reload({ dari: e.target.value })} className="w-28" />
          <span className="text-muted-foreground">–</span>
          <Input type="time" aria-label="Sampai jam" value={s.to} onChange={e => e.target.value && reload({ sampai: e.target.value })} className="w-28" />
          <span className="text-xs text-muted-foreground">{zoneName()}</span>
          {(s.from !== '00:00' || s.to !== '23:59') && <Button variant="ghost" size="sm" onClick={() => reload({ dari: '00:00', sampai: '23:59' })}>Sehari penuh</Button>}
          <div className="ml-auto flex flex-wrap items-center gap-2 text-sm">
            {(Object.keys(s.byPayment) as Payment[]).map(p => (
              <span key={p} className={statusClass(p)}>{s.byPayment[p].label} {s.byPayment[p].count} · {rp(s.byPayment[p].amount)}</span>
            ))}
            <b className="tabular-nums">Total {rp(total)}</b>
          </div>
        </div>
      </CardHeader>
      <Table>
        <TableHeader className="bg-muted/50"><TableRow>
          <TableHead className="pl-6">Jam ({zoneName()})</TableHead><TableHead>Nota</TableHead><TableHead>Pembeli</TableHead><TableHead>Barang</TableHead>
          <TableHead>Pembayaran</TableHead><TableHead className="pr-6 text-right">Total</TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {s.rows.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Tidak ada nota di jam ini.</TableCell></TableRow>}
          {s.rows.map(r => (
            <TableRow key={r.id}>
              <TableCell className="pl-6 tabular-nums">{clock(r.at)}</TableCell>
              <TableCell><Link href={route('kantin.sales.show', r.id)} className="font-mono text-xs hover:underline">{r.number}</Link></TableCell>
              <TableCell>{r.buyer ?? 'Umum'}</TableCell>
              <TableCell className="max-w-80 truncate text-muted-foreground" title={r.items}>{r.items}</TableCell>
              <TableCell><span className={statusClass(r.payment)}>{r.status}</span></TableCell>
              <TableCell className="pr-6 text-right font-medium tabular-nums">{rp(r.total)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}

const chartConfig = { amount: { label: 'Penjualan', color: '#38bdf8' }, margin: { label: 'Laba kotor', color: '#34d399' } } satisfies ChartConfig

export default function Dashboard({ scope, periods, sum, top, pay, noted, costs, compare, daily, owing, lowStock, overpriced, shift }: Props) {
  const can = useCan()
  const itemsHref = useItemsHref()
  const profit = route('kantin.profit.index', scope.view === 'period' && scope.period ? { period: scope.period } : {})
  const pct0 = (v: number) => `${num(v * 100, 0)}%`
  const pct = sum.amount ? ` · margin ${num((sum.margin / sum.amount) * 100, 1)}%` : ''

  return (
    <AppLayout
      title="Dasbor"
      hideTitle
      actions={can('kasir') && <Button render={<Link href={route('kantin.kasir.index')} />}><Calculator /> Buka Kasir</Button>}
    >
      <PriceNotice items={overpriced} />
      <Section title="Saat ini" live note="Tidak tergantung periode.">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-3">
              <CardTitle>Siapa berutang</CardTitle>
              <CardDescription>{owing.people ? `${owing.people} orang · ${rp(owing.credit)} kredit staf & sopir belum dibayar` : 'Semua kredit sudah dibayar.'}</CardDescription>
              <CardAction><Button variant="ghost" size="sm" render={<Link href={route('kantin.debts.index')} />}>Semua <ArrowRight /></Button></CardAction>
            </CardHeader>
            <Table>
              <TableHeader><TableRow><TableHead className="pl-6">Nama</TableHead><TableHead className="pr-6 text-right">Kredit</TableHead></TableRow></TableHeader>
              <TableBody>
                {owing.top.length === 0 && <TableRow><TableCell colSpan={2} className="py-8 text-center text-muted-foreground">Tidak ada yang berutang.</TableCell></TableRow>}
                {owing.top.map(c => (
                  <TableRow key={c.id}>
                    <TableCell className="pl-6">{c.label}</TableCell>
                    <TableCell className="pr-6 text-right tabular-nums">{rp(c.credit)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <Card className="gap-0 pb-0">
            <CardHeader className="pb-3">
              <CardTitle>Stok habis / rendah</CardTitle>
              {itemsHref && <CardAction><Button variant="ghost" size="sm" render={<a href={itemsHref} />}>Barang & Stok <ArrowRight /></Button></CardAction>}
            </CardHeader>
            <Table>
              <TableHeader><TableRow><TableHead className="pl-6">Barang</TableHead><TableHead className="pr-6 text-right">Stok</TableHead></TableRow></TableHeader>
              <TableBody>
                {lowStock.length === 0 && <TableRow><TableCell colSpan={2} className="py-8 text-center text-muted-foreground">Semua barang ada stoknya.</TableCell></TableRow>}
                {lowStock.map(i => (
                  <TableRow key={i.id}>
                    <TableCell className="pl-6">{i.label}</TableCell>
                    <TableCell className={cn('pr-6 text-right tabular-nums', i.onHand < 0 ? 'text-destructive' : 'text-amber-600')}>
                      {num(i.onHand, 2)} <span className="text-xs text-muted-foreground">{i.onHand < 0 ? 'minus' : i.onHand === 0 ? 'habis' : 'rendah'}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </div>
      </Section>

      <Section title="Periode" action={<PeriodPicker value={scope} periods={periods} onPick={q => router.get(location.pathname, q, { preserveScroll: true, preserveState: true })} />}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi icon={ShoppingBasket} label="Penjualan" value={jt(sum.amount)} note={`${num(sum.count)} nota · ${sum.days} hari`} href={profit} change={compare && <Change now={sum.amount} before={compare.amount} />} />
          <Kpi icon={Percent} label="Laba kotor" value={jt(sum.margin)} note={`HPP ${jt(sum.hpp)}${pct}`} tone={sum.margin < 0 ? 'bad' : undefined} href={profit} change={compare && <Change now={sum.margin} before={compare.margin} />} />
          <Kpi icon={Receipt} label="Biaya operasional" value={jt(costs.operating)} note={sum.amount ? `${num((costs.operating / sum.amount) * 100, 1)}% dari penjualan` : undefined}
            href={can('reports') ? route('shared.costs.index') : undefined} />
          <Kpi icon={Landmark} label="Laba bersih" value={costs.net === null ? '–' : jt(costs.net)} tone={costs.net !== null && costs.net < 0 ? 'bad' : undefined}
            note={costs.net === null ? 'pilih satu periode atau satu bulan penuh' : 'setelah gaji dan biaya operasional'} href={costs.net === null ? undefined : profit} />
        </div>
        {compare && <p className="-mt-1 text-right text-xs text-muted-foreground">Perubahan dibanding {compare.label}</p>}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
          <Panel title="Penjualan per hari" className="xl:col-span-3"
            explain={<>Penjualan (nota kasir dan rekap harian dari sheet) dan laba kotor tiap hari yang sudah lewat; hari ini belum dihitung.{can('reports') && ' Klik batang: Laba Rugi periode hari itu, rinci per hari.'}</>}>
              <ChartContainer config={chartConfig} className="h-64 w-full">
                <BarChart data={daily} className={cn(can('reports') && 'cursor-pointer')} onClick={e => {
                  const d = daily.find(x => x.day === e?.activeLabel)
                  const p = d && periods.find(x => x.from <= d.date && d.date <= x.to)
                  if (p && can('reports')) router.visit(route('kantin.profit.index', { period: p.id }))
                }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="day" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={v => num(v / 1000) + 'rb'} />
                  <ChartTooltip content={<ChartTooltipContent formatter={(v, name) => <>{chartConfig[name as keyof typeof chartConfig].label} <b className="ml-auto tabular-nums">{rp(Number(v))}</b></>} />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="amount" fill="var(--color-amount)" radius={4} />
                  <Bar dataKey="margin" fill="var(--color-margin)" radius={4} />
                </BarChart>
              </ChartContainer>
          </Panel>
          <div className="grid gap-5 xl:col-span-2">
            <Panel title="Terlaris" href={profit} detail="Laba Rugi"
              explain={`Lima barang dengan penjualan terbesar di nota kasir periode ini. Nota kasir ${sum.amount ? pct0(noted / sum.amount) : '–'} dari penjualan; sisanya rekap harian dari sheet, yang tidak memuat barang.`}>
              {top.length === 0 ? <p className="py-6 text-center text-muted-foreground">Belum ada nota kasir di rentang ini.</p> : (
                <ul className="grid gap-2.5">
                  <li className="-mt-1 text-xs text-muted-foreground">dari nota kasir · {sum.amount ? pct0(noted / sum.amount) : '–'} dari penjualan</li>
                  {top.map(t => (
                    <li key={t.id} className="grid gap-1">
                      <div className="flex items-baseline justify-between gap-3"><span className="truncate">{t.label}</span><span className="shrink-0 tabular-nums text-muted-foreground">{num(t.qty)}× · <b className="font-medium text-foreground">{rp(t.amount)}</b></span></div>
                      <div className="h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-sky-400" style={{ width: `${(t.amount / top[0].amount) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="Tunai dan kredit" href={route('kantin.sales.index')} detail="Penjualan"
              explain="Cara bayar nota kasir di periode ini. Kredit belum tentu belum dibayar: ia dilunasi tunai di Siapa Berutang atau dipotong di slip saat penggajian.">
              {noted === 0 ? <p className="py-6 text-center text-muted-foreground">Belum ada nota kasir di rentang ini.</p> : (
                <div className="grid gap-3">
                  <p className="-mt-1 text-xs text-muted-foreground">dari nota kasir · {sum.amount ? pct0(noted / sum.amount) : '–'} dari penjualan</p>
                  <div className="flex h-3 overflow-hidden rounded-full bg-muted">
                    {pay.map(p => <div key={p.key} className={p.key === 'cash' ? 'bg-emerald-400' : 'bg-amber-400'} style={{ width: `${(p.amount / noted) * 100}%` }} />)}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {pay.map(p => (
                      <div key={p.key} className="grid gap-0.5">
                        <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><i className={cn('size-2 rounded-full', p.key === 'cash' ? 'bg-emerald-400' : 'bg-amber-400')} />{p.label} · {num(p.count)} nota</span>
                        <span className="font-medium tabular-nums">{rp(p.amount)} <span className="text-xs font-normal text-muted-foreground">{pct0(p.amount / noted)}</span></span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Panel>
          </div>
        </div>
      </Section>

      <Section title="Transaksi per giliran">
        <Shift shift={shift} />
      </Section>
      <FetchedAt />
    </AppLayout>
  )
}
