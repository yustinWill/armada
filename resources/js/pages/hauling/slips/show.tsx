import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { rp } from '@/lib/format'
import { Figures } from '../period-tools'
import { MarkPaid } from '@/components/mark-paid'
import { DriverLink, RouteLink, TripLink, TruckLink } from '../links'
import { printAs } from '@/lib/print'

type Props = { slip: {
  id: number; number: string; driver: string; driverId: number; period: string; wages: number; advances: number; deductions: number; net: number; paid: string | null
  trips: { id: number; number: string; date: string; truck: string; truckId: number; route: string; routeId: number; wage: number; advance: number }[]
  deductionRows: { id: number; date: string; company: string; note: string | null; amount: number }[]
} }

export default function SlipShow({ slip: s }: Props) {
  const can = useCan()
  return (
    <AppLayout title={`Slip ${s.driver}`} active="Periode" facts={[['No.', s.number], ['Sopir', <DriverLink id={s.driverId} name={s.driver} />], ['Periode', s.period], ['Dibayar', s.paid ?? <span className="text-amber-600">belum</span>]]}
      actions={<>
        <Button variant="outline" onClick={() => printAs('Slip Sopir', s.number, s.driver)}><Printer /> Cetak</Button>
        {can('period') && s.net > 0 && <MarkPaid size="default" paid={!!s.paid} pay={route('hauling.slips.pay', s.id)} unpay={route('hauling.slips.unpay', s.id)} what={`slip ${s.number}`} net={s.net} />}
      </>}>
      <Figures items={[
        { label: 'Upah', value: rp(s.wages), note: `${s.trips.length} ritase` },
        { label: '− Uang jalan', value: rp(s.advances) },
        { label: '− Potongan', value: rp(s.deductions) },
        { label: 'Dibayar ke sopir', value: rp(s.net), strong: true, tone: s.net < 0 ? 'bad' : 'good', note: s.net < 0 ? 'Minus: sisa potongan jadi utang sopir.' : undefined },
      ]} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader><CardTitle>Ritase</CardTitle></CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader><TableRow><TableHead className="pl-6">No.</TableHead><TableHead>Tanggal</TableHead><TableHead>Truk</TableHead><TableHead>Rute</TableHead><TableHead className="text-right">Upah</TableHead><TableHead className="pr-6 text-right">Uang jalan</TableHead></TableRow></TableHeader>
              <TableBody>{s.trips.map(t => (
                <TableRow key={t.id}><TableCell className="pl-6"><TripLink id={t.id} number={t.number} /></TableCell><TableCell>{t.date}</TableCell><TableCell><TruckLink id={t.truckId} code={t.truck} /></TableCell><TableCell><RouteLink id={t.routeId} code={t.route} /></TableCell>
                  <TableCell className="text-right tabular-nums">{rp(t.wage)}</TableCell><TableCell className="pr-6 text-right tabular-nums">{rp(t.advance)}</TableCell></TableRow>
              ))}</TableBody>
              <TableFooter><TableRow><TableCell className="pl-6" colSpan={4}>Total</TableCell><TableCell className="text-right">{rp(s.wages)}</TableCell><TableCell className="pr-6 text-right">{rp(s.advances)}</TableCell></TableRow></TableFooter>
            </Table>
          </CardContent>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader><CardTitle>Potongan</CardTitle></CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader><TableRow><TableHead className="pl-6">Tanggal</TableHead><TableHead>Dari</TableHead><TableHead>Keterangan</TableHead><TableHead className="pr-6 text-right">Jumlah</TableHead></TableRow></TableHeader>
              <TableBody>
                {s.deductionRows.length === 0 && <TableRow><TableCell colSpan={4} className="py-6 text-center text-muted-foreground">Tidak ada potongan.</TableCell></TableRow>}
                {s.deductionRows.map(d => (
                  <TableRow key={d.id}><TableCell className="pl-6">{d.date}</TableCell><TableCell>{d.company}</TableCell><TableCell className="max-w-48 truncate">{d.note}</TableCell><TableCell className="pr-6 text-right tabular-nums">{rp(d.amount)}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  )
}
