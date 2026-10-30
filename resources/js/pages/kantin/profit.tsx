import { router } from '@inertiajs/react'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Option } from '@/types'
import { type Overpriced, PriceNotice } from './parts'

type Total = { days: number; count: number; amount: number; hpp: number; margin: number; salaries?: number; estimate?: number; net?: number }
type Day = { date: string; label: string; count: number; amount: number; hpp: number; margin: number; sheet: number }
type Props = {
  period: number | null
  periods: Option[]
  days: Day[]
  total: Total
  byPeriod: (Total & { id: number; name: string; range: string })[]
  overpriced: Overpriced[]
}

const margin = (t: { amount: number; margin: number }) => (t.amount ? num((t.margin / t.amount) * 100, 1) + '%' : '–')
const Money = ({ v, className }: { v: number; className?: string }) => <TableCell className={cn('text-right tabular-nums', v < 0 && 'text-destructive', className)}>{rp(v)}</TableCell>

export default function Profit({ period, periods, days, total: t, byPeriod, overpriced }: Props) {
  const go = (id: string | number) => router.get(location.pathname, { period: id }, { preserveScroll: true, replace: true })
  const current = periods.find(p => p.value === String(period))

  return (
    <AppLayout
      title="Laba Rugi Kantin"
      active="Laporan"
      description="Laba kotor = penjualan − HPP rata-rata bergerak. Laba bersih = laba kotor − gaji karyawan (Gaji Karyawan; perkiraan gaji pokok sampai diposting). Beban lain belum masuk."
      actions={
        <Select items={periods} value={String(period ?? '')} onValueChange={v => go(String(v))}>
          <SelectTrigger className="w-72" aria-label="Periode"><SelectValue placeholder="Belum ada periode" /></SelectTrigger>
          <SelectContent>{periods.map(p => <SelectItem key={p.value} value={String(p.value)}>{p.label}</SelectItem>)}</SelectContent>
        </Select>
      }
    >
      <PriceNotice items={overpriced} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {([
          ['Penjualan', rp(t.amount), `${num(t.count)} nota · ${t.days} hari`, false],
          ['HPP', rp(t.hpp), 'rata-rata bergerak', false],
          ['Laba kotor', rp(t.margin), `margin ${margin(t)}`, t.margin < 0],
          ['Laba bersih', rp(t.net ?? t.margin), `setelah gaji karyawan ${rp(t.salaries ?? 0)}${t.estimate ? ` (termasuk perkiraan ${rp(t.estimate)} belum diposting)` : ''}`, (t.net ?? t.margin) < 0],
        ] as const).map(([label, value, note, bad]) => (
          <Card key={label} size="sm"><CardHeader>
            <CardDescription className="text-xs font-medium tracking-wide uppercase">{label}</CardDescription>
            <div className={cn('text-2xl font-semibold tracking-tight tabular-nums', bad && 'text-destructive')}>{value}</div>
            <p className="text-xs text-muted-foreground">{note}</p>
          </CardHeader></Card>
        ))}
      </div>

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4"><CardTitle>Per hari</CardTitle><CardDescription>{current?.label}</CardDescription></CardHeader>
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

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4"><CardTitle>Per periode</CardTitle></CardHeader>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Periode</TableHead><TableHead className="text-right">Hari</TableHead><TableHead className="text-right">Nota</TableHead>
            <TableHead className="text-right">Penjualan</TableHead><TableHead className="text-right">HPP</TableHead><TableHead className="text-right">Laba kotor</TableHead>
            <TableHead className="text-right">Margin</TableHead><TableHead className="text-right">Gaji karyawan</TableHead><TableHead className="pr-4 text-right">Laba bersih</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {byPeriod.map(p => (
              <TableRow key={p.id} className={cn(p.id === period && 'bg-muted/50')}>
                <TableCell className="pl-4">
                  <button type="button" className="font-medium underline-offset-2 hover:underline" onClick={() => go(p.id)}>{p.name}</button>
                  <span className="ml-2 text-xs text-muted-foreground">{p.range}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">{p.days}</TableCell>
                <TableCell className="text-right tabular-nums">{num(p.count)}</TableCell>
                <Money v={p.amount} /><Money v={p.hpp} /><Money v={p.margin} />
                <TableCell className="text-right tabular-nums">{margin(p)}</TableCell>
                <TableCell className="text-right tabular-nums" title={p.estimate ? `termasuk perkiraan ${rp(p.estimate)} belum diposting` : undefined}>
                  {p.salaries ? <>{rp(p.salaries)}{p.estimate ? <span className="text-muted-foreground">*</span> : null}</> : '–'}
                </TableCell>
                <TableCell className={cn('pr-4 text-right font-medium tabular-nums', (p.net ?? 0) < 0 && 'text-destructive')}>{rp(p.net ?? p.margin)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {byPeriod.some(p => p.estimate) && <p className="border-t px-4 py-2 text-xs text-muted-foreground">* termasuk perkiraan gaji pokok karyawan yang gajinya belum diposting di Gaji Karyawan.</p>}
      </Card>
    </AppLayout>
  )
}
