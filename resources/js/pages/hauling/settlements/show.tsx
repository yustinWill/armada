import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Figures } from '../period-tools'
import { MarkPaid } from '@/components/mark-paid'

type Line = { truck: string; trips: number; tonnes: number; income: number; wages: number; fuel: number; workshop: number; other: number; leasing: number; profit: number }
type Props = { settlement: { id: number; number: string; partner: string; period: string; profit: number; carried: number; dp: number; deductions: number; net: number; paid: string | null; lines: Line[] } }

const money: [keyof Line, string][] = [['income', 'Pendapatan'], ['wages', 'Upah sopir'], ['fuel', 'Solar'], ['workshop', 'Bengkel'], ['other', 'Biaya lain'], ['leasing', 'Leasing'], ['profit', 'Laba']]

export default function SettlementShow({ settlement: s }: Props) {
  const can = useCan()
  const sum = (k: keyof Line) => s.lines.reduce((t, l) => t + (l[k] as number), 0)
  return (
    <AppLayout title={`Settlement ${s.partner}`} active="Periode" facts={[['No.', s.number], ['Mitra', s.partner], ['Periode', s.period], ['Dibayar', s.paid ?? <span className="text-amber-600">belum</span>]]}
      actions={<>
        <Button variant="outline" onClick={() => print()}><Printer /> Cetak</Button>
        {can('period') && s.net > 0 && <MarkPaid size="default" paid={!!s.paid} pay={route('hauling.settlements.pay', s.id)} unpay={route('hauling.settlements.unpay', s.id)} what={`settlement ${s.number}`} net={s.net} />}
      </>}>
      <Figures items={[
        { label: 'Laba truk', value: rp(s.profit), tone: s.profit < 0 ? 'bad' : undefined },
        { label: 'Rugi periode lalu', value: rp(s.carried), tone: s.carried < 0 ? 'bad' : undefined },
        { label: '− Cicilan DP & potongan', value: rp(s.dp + s.deductions) },
        { label: 'Hasil', value: rp(s.net), strong: true, tone: s.net < 0 ? 'bad' : 'good', note: s.net < 0 ? 'Tidak dibayar; dibawa ke settlement berikutnya.' : undefined },
      ]} />
      <Card>
        <CardHeader><CardTitle>Per truk</CardTitle></CardHeader>
        <CardContent className="px-0">
          <Table>
            <TableHeader><TableRow>
              <TableHead className="pl-6">Truk</TableHead><TableHead className="text-right">Ritase</TableHead><TableHead className="text-right">Ton</TableHead>
              {money.map(([k, l]) => <TableHead key={k} className={cn('text-right', k === 'profit' && 'pr-6')}>{l}</TableHead>)}
            </TableRow></TableHeader>
            <TableBody>{s.lines.map(l => (
              <TableRow key={l.truck}>
                <TableCell className="pl-6 font-semibold">{l.truck}</TableCell><TableCell className="text-right">{l.trips}</TableCell><TableCell className="text-right tabular-nums">{num(l.tonnes, 1)}</TableCell>
                {money.map(([k]) => <TableCell key={k} className={cn('text-right tabular-nums', k === 'profit' && 'pr-6 font-semibold', k === 'profit' && l.profit < 0 && 'text-red-600')}>{rp(l[k] as number)}</TableCell>)}
              </TableRow>
            ))}</TableBody>
            <TableFooter><TableRow>
              <TableCell className="pl-6">Total</TableCell><TableCell className="text-right">{sum('trips')}</TableCell><TableCell className="text-right">{num(sum('tonnes'), 1)}</TableCell>
              {money.map(([k]) => <TableCell key={k} className={cn('text-right tabular-nums', k === 'profit' && 'pr-6')}>{rp(sum(k))}</TableCell>)}
            </TableRow></TableFooter>
          </Table>
        </CardContent>
      </Card>
    </AppLayout>
  )
}
