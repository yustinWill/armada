import { type PeriodChoice, PeriodFilter, type ScopeValue } from '@/components/period-picker'
import { Kpi } from '@/components/kpi'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Landmark, Package, Percent, ShoppingBasket } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Option } from '@/types'
import { type Overpriced, PriceNotice } from './parts'

type Total = { days: number; count: number; amount: number; hpp: number; margin: number; salaries?: number; estimate?: number; costs?: number; net?: number }
type Day = { date: string; label: string; count: number; amount: number; hpp: number; margin: number; sheet: number }
type Props = {
  period: number | null
  scope: ScopeValue
  choices: PeriodChoice[]
  days: Day[]
  total: Total
  overpriced: Overpriced[]
}

const margin = (t: { amount: number; margin: number }) => (t.amount ? num((t.margin / t.amount) * 100, 1) + '%' : '–')
const Money = ({ v, className }: { v: number; className?: string }) => <TableCell className={cn('text-right tabular-nums', v < 0 && 'text-destructive', className)}>{rp(v)}</TableCell>

export default function Profit({ period, scope, choices, days, total: t, overpriced }: Props) {

  return (
    <AppLayout
      title="Laba Rugi Kantin"
      active="Laporan"
      actions={
        <PeriodFilter scope={scope} periods={choices} filters={{}} modes={['period']} />
      }
    >
      <PriceNotice items={overpriced} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi icon={ShoppingBasket} label="Penjualan" value={rp(t.amount)} note={`${num(t.count)} nota · ${t.days} hari`} />
        <Kpi icon={Package} label="HPP" value={rp(t.hpp)} note="rata-rata bergerak" />
        <Kpi icon={Percent} label="Laba kotor" value={rp(t.margin)} note={`margin ${margin(t)}`} tone={t.margin < 0 ? 'bad' : undefined} />
        <Kpi icon={Landmark} label="Laba bersih" value={rp(t.net ?? t.margin)} tone={(t.net ?? t.margin) < 0 ? 'bad' : undefined}
          note={`setelah gaji ${rp(t.salaries ?? 0)}${t.estimate ? ` (termasuk perkiraan ${rp(t.estimate)})` : ''} dan biaya operasional ${rp(t.costs ?? 0)}`} />
      </div>

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4"><CardTitle>Per hari</CardTitle><CardDescription>{scope.label}</CardDescription></CardHeader>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Tanggal</TableHead><TableHead className="text-right">Nota</TableHead><TableHead className="text-right">Penjualan</TableHead>
            <TableHead className="text-right">HPP</TableHead><TableHead className="text-right">Laba kotor</TableHead><TableHead className="pr-4 text-right">Margin</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {days.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Belum ada penjualan di periode ini.</TableCell></TableRow>}
            {days.map(d => (
              <TableRow key={d.date}>
                <TableCell className="pl-4">{d.label}
                  {d.sheet > 0 && <span className="ml-1 text-xs text-muted-foreground">· {d.sheet === d.amount ? 'rekap sheet' : `termasuk rekap sheet ${rp(d.sheet)}`}</span>}
                </TableCell>
                <TableCell className="text-right tabular-nums">{num(d.count)}</TableCell>
                <Money v={d.amount} /><Money v={d.hpp} /><Money v={d.margin} />
                <TableCell className="pr-4 text-right tabular-nums">{margin(d)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          {days.length > 0 && <TableFooter><TableRow>
            <TableCell className="pl-4">Total</TableCell><TableCell className="text-right tabular-nums">{num(t.count)}</TableCell>
            <Money v={t.amount} /><Money v={t.hpp} /><Money v={t.margin} /><TableCell className="pr-4 text-right tabular-nums">{margin(t)}</TableCell>
          </TableRow></TableFooter>}
        </Table>
      </Card>
    </AppLayout>
  )
}
