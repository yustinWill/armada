import { Link, router } from '@inertiajs/react'
import { ArrowRight, Calculator, Clock } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Section } from '@/components/dash-section'
import { type PeriodChoice, PeriodPicker, type ScopeValue } from '@/components/period-picker'
import { FetchedAt } from '@/components/fetched-at'
import AppLayout from '@/layouts/app-layout'
import { clock, jt, num, rp, zoneName } from '@/lib/format'
import { cn } from '@/lib/utils'
import { type Overpriced, PriceNotice, statusClass, type Payment, type SaleRow, useItemsHref } from './parts'
import { useCan } from '@/lib/can'

type Total = { days: number; count: number; amount: number; hpp: number; margin: number }
type Props = {
  lastDay: string
  scope: ScopeValue
  periods: PeriodChoice[]
  day: Total
  sum: Total
  daily: { day: string; amount: number; margin: number }[]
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
        <CardTitle>Transaksi</CardTitle>
        <CardDescription>Nota yang dicatat kasir pada tanggal dan jam yang dipilih, misalnya satu giliran jaga.</CardDescription>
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

function Stat({ label, value, note, bad, href }: { label: string; value: string; note: string; bad?: boolean; href: string }) {
  return (
    <Link href={href} className="group">
      <Card size="sm" className="h-full transition-colors group-hover:bg-muted/50">
        <CardHeader>
          <CardDescription className="flex items-center justify-between text-xs font-medium tracking-wide uppercase">{label} <ArrowRight className="size-3.5 opacity-40 transition-opacity group-hover:opacity-80" /></CardDescription>
          <div className={cn('text-2xl font-semibold tracking-tight tabular-nums', bad && 'text-destructive')}>{value}</div>
          <p className="text-xs text-muted-foreground">{note}</p>
        </CardHeader>
      </Card>
    </Link>
  )
}

const chartConfig = { amount: { label: 'Penjualan', color: '#38bdf8' }, margin: { label: 'Laba kotor', color: '#34d399' } } satisfies ChartConfig

export default function Dashboard({ lastDay, scope, periods, day, sum, daily, owing, lowStock, overpriced, shift }: Props) {
  const can = useCan()
  const itemsHref = useItemsHref()
  const pct = sum.amount ? ` · margin ${num((sum.margin / sum.amount) * 100, 1)}%` : ''

  return (
    <AppLayout
      title="Dasbor"
      actions={can('kasir') && <Button render={<Link href={route('kantin.kasir.index')} />}><Calculator /> Buka Kasir</Button>}
    >
      <PriceNotice items={overpriced} />
      <Section title="Saat ini" live note="Tidak tergantung periode.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Stat label={`Penjualan ${lastDay}`} value={rp(day.amount)} note={`${day.count} nota · laba kotor ${rp(day.margin)} · hari terakhir ada penjualan`} href={route('kantin.kasir.index')} />
          <Stat label="Kredit staf & sopir" value={rp(owing.credit)} note={`${owing.people} orang belum bayar`} href={route('kantin.debts.index')} />
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-3">
              <CardTitle>Siapa berutang</CardTitle>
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
        <div className="grid gap-3 sm:grid-cols-2">
          <Stat label="Penjualan" value={jt(sum.amount)} note={`${num(sum.count)} nota · ${sum.days} hari`} href={route('kantin.profit.index', scope.view === 'period' && scope.period ? { period: scope.period } : {})} />
          <Stat label="Laba kotor" value={jt(sum.margin)} note={`HPP ${jt(sum.hpp)}${pct}`} bad={sum.margin < 0} href={route('kantin.profit.index', scope.view === 'period' && scope.period ? { period: scope.period } : {})} />
        </div>
        <Card>
          <CardHeader><CardTitle>Penjualan per hari</CardTitle><CardDescription>{scope.label}</CardDescription></CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="h-64 w-full">
              <BarChart data={daily}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={v => num(v / 1000) + 'rb'} />
                <ChartTooltip content={<ChartTooltipContent formatter={(v, name) => <>{chartConfig[name as keyof typeof chartConfig].label} <b className="ml-auto tabular-nums">{rp(Number(v))}</b></>} />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="amount" fill="var(--color-amount)" radius={4} />
                <Bar dataKey="margin" fill="var(--color-margin)" radius={4} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </Section>

      <Section title="Transaksi per giliran" note="Tanggal dan jam dipilih sendiri di bawah.">
        <Shift shift={shift} />
      </Section>
      <FetchedAt />
    </AppLayout>
  )
}
