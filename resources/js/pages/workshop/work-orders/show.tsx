import { Link } from '@inertiajs/react'
import { ArrowLeft, CheckCircle2, Info, Pencil } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Ref, useOpens } from '@/components/ref'
import AppLayout from '@/layouts/app-layout'
import { num, rp, stamp } from '@/lib/format'
import { FinishDialog, WAITING } from './index'
import { useCan } from '@/lib/can'

type Mech = { label: string; code: string }
type WorkOrder = {
  id: number; number: string; vehicle: string; vehicleCode: string; truckId: number | null; truckCompany: string | null; driverId: number | null; contactId: number | null; contactCode: string | null
  done: boolean; lark: boolean; inAt: string; outAt: string | null
  driver: string | null; mechanics: Mech[]; billTo: string; billing: 'hauling' | 'partner' | 'customer'; billingLabel: string; partner: string | null
  payment: string; credit: boolean; dueOn: string | null; complaint: string | null
  partsTotal: number; serviceTotal: number; total: number; cost: number; paid: number
  parts: { id: number; item: string; itemId: number; qty: number; price: number; amount: number; unitCost: number | null; margin: number | null }[]
  services: { id: number; item: string; itemId: number; mechanics: Mech[]; qty: number; price: number; amount: number; share: number | null }[]
  receipts: { id: number; date: string; amount: number; note: string | null }[]
}

const Item = ({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) => (
  <div className={wide ? 'sm:col-span-2' : undefined}><div className="text-xs text-muted-foreground">{label}</div><div className="text-sm">{children}</div></div>
)

export default function ShowWorkOrder({ workOrder: w, mechanicShare }: { workOrder: WorkOrder; mechanicShare: number }) {
  const can = useCan()
  const [finishing, setFinishing] = useState(false)
  const opens = useOpens()
  // key points open their detail: the truck and driver in Hauling (if this user may open it), the rest where they live
  const hauling = w.truckCompany ?? 'HL' // the truck's own Hauling; a driver without one opens in the first
  const truck = w.truckId && opens(hauling) ? route('hauling.trucks.show', { company: hauling, truck: w.truckId }) : null
  const vehicle = <Ref href={truck ?? route('workshop.vehicles.index', { q: w.vehicleCode })}>{w.vehicle}</Ref>
  const driver = w.driver && <Ref href={w.driverId && opens(hauling) ? route('hauling.drivers.show', { company: hauling, contact: w.driverId }) : null}>{w.driver}</Ref>
  const billTo = <Ref href={w.contactCode ? route('shared.contacts.index', { q: w.contactCode }) : null}>{w.billTo}</Ref>
  const mechanics = (list: Mech[]) => list.map((m, i) => <span key={m.code}>{i > 0 && ', '}<Ref href={route('workshop.mechanics.index', { q: m.code })}>{m.label}</Ref></span>)

  return (
    <AppLayout
      title={w.number}
      active="Harian"
      facts={[
        ['Kendaraan', vehicle],
        ['Status', w.done ? <Badge variant="secondary">Selesai</Badge> : <span className={WAITING}>Di bengkel</span>],
        ['Masuk', stamp(w.inAt)], ['Keluar', w.outAt ? stamp(w.outAt) : '–'],
        ['Sopir', driver ?? '–'], ['Ditagih ke', billTo],
      ]}
      actions={<>
        <Button variant="ghost" render={<Link href={route('workshop.work-orders.index')} />}><ArrowLeft /> Work order</Button>
        {can('entry') && !w.lark && <Button variant="outline" render={<Link href={route('workshop.work-orders.edit', w.id)} />}><Pencil /> Ubah</Button>}
        {can('entry') && !w.done && <Button onClick={() => setFinishing(true)}><CheckCircle2 /> Selesai</Button>}
      </>}
    >
      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Item label="Masuk">{stamp(w.inAt)}</Item>
          <Item label="Keluar">{w.outAt ? stamp(w.outAt) : 'Masih di bengkel'}</Item>
          <Item label="Sopir">{driver ?? '–'}</Item>
          <Item label="Mekanik">{w.mechanics.length ? mechanics(w.mechanics) : 'Belum ditugaskan'}</Item>
          <Item label="Ditagih ke" wide>{billTo}</Item>
          <Item label="Pembayaran">{w.payment}</Item>
          <Item label="Jatuh tempo">{w.dueOn ?? '–'}</Item>
          <Item label="Keluhan" wide>{w.complaint ?? '–'}</Item>
          {w.billing !== 'customer' && !w.lark && (
            <div className="flex gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900 sm:col-span-2 lg:col-span-4 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
              <Info className="mt-0.5 size-4 shrink-0" />
              <span><b>{w.billingLabel}.</b> {w.billing === 'hauling'
                ? <>Ditagihkan ke [HL] Armada Hauling dan ditandai ke truk <Ref href={truck}>{w.vehicleCode}</Ref> (masuk P&L truk).</>
                : <>Ditagihkan ke [HL] Armada Hauling sebagai biaya truk <Ref href={truck}>{w.vehicleCode}</Ref>; mitra {w.partner} menanggungnya lewat laba truk di settlement.</>}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {w.parts.length > 0 && (
        <Card className="gap-0 pb-0">
          <CardHeader className="pb-4"><CardTitle>Barang</CardTitle></CardHeader>
          <Table>
            <TableHeader className="bg-muted/50"><TableRow>
              <TableHead className="pl-6">Barang</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Harga jual</TableHead>
              <TableHead className="text-right">Jumlah</TableHead><TableHead className="text-right">HPP</TableHead><TableHead className="pr-6 text-right">Margin</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {w.parts.map(l => (
                <TableRow key={l.id}>
                  <TableCell className="pl-6"><Ref href={can('reports') ? route('shared.items.show', l.itemId) : null}>{l.item}</Ref></TableCell>
                  <TableCell className="text-right tabular-nums">{num(l.qty, 2)}</TableCell>
                  <TableCell className="text-right tabular-nums">{rp(l.price)}</TableCell>
                  <TableCell className="text-right tabular-nums">{rp(l.amount)}</TableCell>
                  <TableCell className="text-right tabular-nums">{l.unitCost === null ? <span className="text-muted-foreground">Belum diposting</span>
                    : l.unitCost > 0 ? rp(l.unitCost) : <span className="font-medium text-amber-600">HPP Rp 0</span>}</TableCell>
                  <TableCell className="pr-6 text-right tabular-nums">{rp(l.margin)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {w.services.length > 0 && (
        <Card className="gap-0 pb-0">
          <CardHeader className="pb-4"><CardTitle>Jasa</CardTitle></CardHeader>
          <Table>
            <TableHeader className="bg-muted/50"><TableRow>
              <TableHead className="pl-6">Jasa</TableHead><TableHead>Mekanik</TableHead><TableHead className="text-right">Qty</TableHead><TableHead className="text-right">Fee</TableHead>
              <TableHead className="text-right">Jumlah</TableHead><TableHead className="pr-6 text-right">Bagian per mekanik ({num(mechanicShare * 100)}%)</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {w.services.map(l => (
                <TableRow key={l.id}>
                  <TableCell className="pl-6"><Ref href={can('reports') ? route('shared.items.show', l.itemId) : null}>{l.item}</Ref></TableCell>
                  <TableCell>{l.mechanics.length ? mechanics(l.mechanics) : '–'}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(l.qty, 2)}</TableCell>
                  <TableCell className="text-right tabular-nums">{rp(l.price)}</TableCell>
                  <TableCell className="text-right tabular-nums">{rp(l.amount)}</TableCell>
                  <TableCell className="pr-6 text-right tabular-nums">{rp(l.share)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Card size="sm">
        <CardContent className="flex flex-wrap items-center justify-end gap-8">
          {([['Barang', w.partsTotal], ['Jasa', w.serviceTotal], ['HPP barang', w.cost], ...(w.credit ? [['Sudah dibayar', w.paid]] : [])] as [string, number][]).map(([label, v]) => (
            <div key={label} className="text-right"><div className="text-xs text-muted-foreground">{label}</div><div className="tabular-nums">{rp(v)}</div></div>
          ))}
          <div className="text-right"><div className="text-xs text-muted-foreground">Total</div><div className="text-xl font-semibold tabular-nums">{rp(w.total)}</div></div>
        </CardContent>
      </Card>

      {w.receipts.length > 0 && (
        <Card className="gap-0 pb-0">
          <CardHeader className="pb-4"><CardTitle>Cicilan diterima</CardTitle></CardHeader>
          <Table>
            <TableBody>
              {w.receipts.map(r => (
                <TableRow key={r.id}><TableCell className="pl-6">{r.date}</TableCell><TableCell>{r.note ?? '–'}</TableCell><TableCell className="pr-6 text-right tabular-nums">{rp(r.amount)}</TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <FinishDialog workOrder={finishing ? { id: w.id, number: w.number, vehicle: w.vehicleCode } : null} onClose={() => setFinishing(false)} />
    </AppLayout>
  )
}
