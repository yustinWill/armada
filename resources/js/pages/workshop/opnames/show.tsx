import { Link } from '@inertiajs/react'
import { ArrowLeft } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Ref } from '@/components/ref'
import { useCan } from '@/lib/can'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'

type Opname = {
  number: string; date: string; countedBy: string | null; value: number
  lines: { id: number; item: string; itemId: number; system: number; counted: number; diff: number; unitCost: number; value: number }[]
}

export default function ShowOpname({ opname: o }: { opname: Opname }) {
  const can = useCan()
  return (
    <AppLayout title={o.number} active="Persediaan" facts={[['Tanggal hitung', o.date], ['Dihitung oleh', o.countedBy ?? '–']]}
      actions={<Button variant="ghost" render={<Link href={route('shared.opnames.index')} />}><ArrowLeft /> Stok opname</Button>}>
      <Card className="gap-0 overflow-hidden py-0">
        <CardContent className="px-0">
          <Table>
            <TableHeader className="bg-muted/50"><TableRow>
              <TableHead className="pl-4">Barang</TableHead><TableHead className="text-right">Stok sistem</TableHead><TableHead className="text-right">Hitung fisik</TableHead>
              <TableHead className="text-right">Selisih</TableHead><TableHead className="text-right">HPP rata²</TableHead><TableHead className="pr-4 text-right">Nilai selisih</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {o.lines.map(l => (
                <TableRow key={l.id}>
                  <TableCell className="pl-4"><Ref href={can('reports') ? route('shared.items.show', l.itemId) : null}>{l.item}</Ref></TableCell>
                  <TableCell className="text-right tabular-nums">{num(l.system, 2)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(l.counted, 2)}</TableCell>
                  <TableCell className={l.diff < 0 ? 'text-right font-medium text-red-600 tabular-nums' : 'text-right tabular-nums'}>{l.diff === 0 ? 'cocok' : (l.diff > 0 ? '+' : '') + num(l.diff, 2)}</TableCell>
                  <TableCell className="text-right tabular-nums">{l.unitCost > 0 ? rp(l.unitCost) : <span className="font-medium text-amber-600">HPP Rp 0</span>}</TableCell>
                  <TableCell className="pr-4 text-right tabular-nums">{rp(l.value)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter><TableRow>
              <TableCell colSpan={5} className="pl-4">Nilai penyesuaian</TableCell><TableCell className="pr-4 text-right tabular-nums">{rp(o.value)}</TableCell>
            </TableRow></TableFooter>
          </Table>
        </CardContent>
      </Card>
    </AppLayout>
  )
}
