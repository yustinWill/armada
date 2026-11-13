import { Link } from '@inertiajs/react'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { num, rp } from '@/lib/format'
import type { Option } from '@/types'
import { type Rate, RateForm } from './rate-form'

type Customer = { id: number; label: string; rate: Rate | null; trips30: number; tonnes30: number; receivable: number; overdue: number }

/** Pelanggan Hauling: each customer, the tarif in force today, how much they ship and what they still owe. */
export default function Customers({ customers, bases, options }: { customers: Customer[]; bases: Option[]; options: Option[] }) {
  const can = useCan()
  const [adding, setAdding] = useState(false)
  return (
    <AppLayout title="Pelanggan" active="Master" description="Pelanggan Hauling dengan tarif yang berlaku hari ini, ritase 30 hari terakhir, dan piutangnya. Buka pelanggan untuk riwayat tarif, tagihan, ritase, dan perubahannya."
      actions={can('masters') && <Button onClick={() => setAdding(true)}><Plus /> Tambah tarif</Button>}>
      <Card className="gap-0 overflow-hidden py-0">
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Pelanggan</TableHead><TableHead className="text-right">Tarif berlaku</TableHead><TableHead>Berat ditagih</TableHead><TableHead className="text-right">Toleransi susut</TableHead>
            <TableHead className="text-right">30 hari</TableHead><TableHead className="pr-4 text-right">Piutang</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {customers.length === 0 && <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">Belum ada pelanggan dengan tarif.</TableCell></TableRow>}
            {customers.map(c => (
              <TableRow key={c.id}>
                <TableCell className="pl-4 font-medium"><Link href={route('hauling.customers.show', c.id)} className="text-primary hover:underline">{c.label}</Link></TableCell>
                <TableCell className="text-right tabular-nums">{c.rate ? <>{rp(c.rate.rate_ton_km)}/ton-km<div className="text-xs text-muted-foreground">sejak {c.rate.validFromLabel}</div></> : <span className="text-muted-foreground">belum ada</span>}</TableCell>
                <TableCell>{c.rate?.basisLabel ?? '–'}</TableCell>
                <TableCell className="text-right tabular-nums">{c.rate ? `${num(c.rate.shrink_tolerance_pct * 100, 2)}%` : '–'}</TableCell>
                <TableCell className="text-right tabular-nums">{num(c.trips30)} rit<div className="text-xs text-muted-foreground">{num(c.tonnes30, 1)} ton</div></TableCell>
                <TableCell className="pr-4 text-right tabular-nums">{rp(c.receivable)}{c.overdue > 0 && <div className="text-xs text-red-600">{rp(c.overdue)} lewat jatuh tempo</div>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      {adding && <RateForm rate={null} bases={bases} customers={options} onClose={() => setAdding(false)} />}
    </AppLayout>
  )
}
