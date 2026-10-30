import { Link } from '@inertiajs/react'
import { ArrowRight, Calculator } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { jt, num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PriceNotice, useItemsHref } from './parts'
import { useCan } from '@/lib/can'

type Total = { days: number; count: number; amount: number; hpp: number; margin: number }
type Props = {
  lastDay: string
  period: string | null
  day: Total
  sum: Total
  daily: { day: string; amount: number; margin: number }[]
  owing: { people: number; owed: number; potong: number; top: { id: number; label: string; credit: number; potong: number }[] }
  lowStock: { id: number; label: string; onHand: number }[]
  overpriced: { id: number; label: string; buy: number; sell: number }[]
}

function Stat({ label, value, note, bad, href }: { label: string; value: string; note: string; bad?: boolean; href: string }) {
  return (
    <Link href={href}>
      <Card size="sm" className="h-full transition-colors hover:bg-muted/50">
        <CardHeader>
          <CardDescription className="text-xs font-medium tracking-wide uppercase">{label}</CardDescription>
          <div className={cn('text-2xl font-semibold tracking-tight tabular-nums', bad && 'text-destructive')}>{value}</div>
          <p className="text-xs text-muted-foreground">{note}</p>
        </CardHeader>
      </Card>
    </Link>
  )
}

const chartConfig = { amount: { label: 'Penjualan', color: '#38bdf8' }, margin: { label: 'Laba kotor', color: '#34d399' } } satisfies ChartConfig

export default function Dashboard({ lastDay, period, day, sum, daily, owing, lowStock, overpriced }: Props) {
  const can = useCan()
  const itemsHref = useItemsHref()
  const pct = sum.amount ? ` · margin ${num((sum.margin / sum.amount) * 100, 1)}%` : ''

  return (
    <AppLayout
      title="Dasbor"
      description={period ? `Periode penjualan terakhir: ${period}` : 'Belum ada periode'}
      actions={can('kasir') && <Button render={<Link href={route('kantin.kasir.index')} />}><Calculator /> Buka Kasir</Button>}
    >
      <PriceNotice items={overpriced} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={`Penjualan ${lastDay}`} value={rp(day.amount)} note={`${day.count} nota · laba kotor ${rp(day.margin)}`} href={route('kantin.kasir.index')} />
        <Stat label="Penjualan periode" value={jt(sum.amount)} note={`${num(sum.count)} nota · ${sum.days} hari`} href={route('kantin.profit.index')} />
        <Stat label="Laba kotor periode" value={jt(sum.margin)} note={`HPP ${jt(sum.hpp)}${pct}`} bad={sum.margin < 0} href={route('kantin.profit.index')} />
        <Stat label="Piutang staf & sopir" value={rp(owing.owed)} note={`${owing.people} orang · potong ${rp(owing.potong)}`} href={route('kantin.debts.index')} />
      </div>

      <Card>
        <CardHeader><CardTitle>Penjualan per hari</CardTitle><CardDescription>{period}</CardDescription></CardHeader>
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

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="gap-0 pb-0">
          <CardHeader className="pb-3">
            <CardTitle>Siapa berutang</CardTitle>
            <CardAction><Button variant="ghost" size="sm" render={<Link href={route('kantin.debts.index')} />}>Semua <ArrowRight /></Button></CardAction>
          </CardHeader>
          <Table>
            <TableHeader><TableRow><TableHead className="pl-6">Nama</TableHead><TableHead className="text-right">Kredit</TableHead><TableHead className="pr-6 text-right">Potong gaji</TableHead></TableRow></TableHeader>
            <TableBody>
              {owing.top.length === 0 && <TableRow><TableCell colSpan={3} className="py-8 text-center text-muted-foreground">Tidak ada yang berutang.</TableCell></TableRow>}
              {owing.top.map(c => (
                <TableRow key={c.id}>
                  <TableCell className="pl-6">{c.label}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.credit > 0 ? rp(c.credit) : '–'}</TableCell>
                  <TableCell className="pr-6 text-right tabular-nums">{c.potong > 0 ? rp(c.potong) : '–'}</TableCell>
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
    </AppLayout>
  )
}
