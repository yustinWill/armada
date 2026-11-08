import { Link, router } from '@inertiajs/react'
import { ArrowRight, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Section } from '@/components/dash-section'
import { type PeriodChoice, PeriodPicker, type ScopeValue } from '@/components/period-picker'
import { FetchedAt } from '@/components/fetched-at'
import AppLayout from '@/layouts/app-layout'
import { jt, num, rp, stamp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { WAITING } from './work-orders/index'
import type { MechanicRow } from './mechanic-status'

type Props = {
  scope: ScopeValue
  periods: PeriodChoice[]
  kpis: {
    open: number; working: number; sales: number; orders: number; services: number; partSales: number; partMargin: number | null
    credit: number; potong: number; lowStock: number; zeroLines: number; zeroSales: number
  }
  inWorkshop: { id: number; vehicle: string; complaint: string | null; inAt: string; mechanics: string[] }[]
  mechanics: MechanicRow[]
  zeroCost: { id: number; label: string; onHand: number; sold: number; price: number }[]
  itemsUrl: string
}

function Stat({ label, value, note, tone, href }: { label: string; value: string; note?: string; tone?: 'bad' | 'warn'; href?: string }) {
  const body = (
    <Card size="sm" className={cn('h-full', href && 'transition-colors group-hover:bg-muted/50')}>
      <CardHeader>
        <CardDescription className="flex items-center justify-between text-xs font-medium tracking-wide uppercase">{label} {href && <ArrowRight className="size-3.5 opacity-40 transition-opacity group-hover:opacity-80" />}</CardDescription>
        <div className={cn('text-2xl font-semibold tracking-tight tabular-nums', tone === 'bad' && 'text-red-600', tone === 'warn' && 'text-amber-600')}>{value}</div>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </CardHeader>
    </Card>
  )
  return href ? <Link href={href} className="group">{body}</Link> : body
}

export default function Dashboard({ scope, periods, kpis: k, inWorkshop, zeroCost, itemsUrl, mechanics }: Props) {
  const free = mechanics.filter(m => m.status === 'idle')
  const idleLong = mechanics.filter(m => m.idleLong).length
  return (
    <AppLayout title="Dasbor">
      <Section title="Saat ini" live note="Tidak tergantung periode.">
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Di bengkel sekarang" value={num(k.open)} note={`${k.working} dikerjakan · ${k.open - k.working} menunggu`} tone={k.open - k.working ? 'warn' : undefined} href={route('workshop.board.index')} />
          <Stat label="Piutang belum lunas" value={jt(k.credit + k.potong)} note={`kredit ${rp(k.credit)} · potong ${rp(k.potong)}`} href={route('workshop.receivables.index')} />
          <Stat label="Stok di bawah minimum" value={num(k.lowStock)} note="suku cadang, termasuk yang habis / minus" tone={k.lowStock ? 'bad' : undefined} />
        </div>

        <div className="grid gap-5 xl:grid-cols-5">
          <Card className="xl:col-span-3">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Wrench className="size-4" /> Di bengkel sekarang</CardTitle>
              <CardDescription>
                Urut dari yang paling lama masuk.
                {/* the mechanics in one line; their board is on Papan Mekanik */}
                {mechanics.length > 0 && (
                  <span className="mt-1 block text-foreground">
                    Mekanik: <b>{mechanics.length - free.length} kerja</b> · <b className={cn(free.length && inWorkshop.some(w => !w.mechanics.length) && 'text-amber-600')}>{free.length} siap</b>
                    {free.length > 0 && <span className="text-muted-foreground"> ({free.map(m => m.name).join(', ')})</span>}
                    {idleLong > 0 && <span className="text-amber-600"> · {idleLong} nganggur ≥3 hari</span>}
                  </span>
                )}
              </CardDescription>
              <CardAction><Button variant="ghost" size="sm" render={<Link href={route('workshop.board.index')} />}>Papan mekanik <ArrowRight /></Button></CardAction>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader><TableRow>
                  <TableHead className="pl-6">Kendaraan</TableHead><TableHead>Keluhan</TableHead><TableHead>Masuk</TableHead><TableHead className="pr-6">Mekanik</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {inWorkshop.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">Tidak ada kendaraan di bengkel.</TableCell></TableRow>}
                  {inWorkshop.map(w => (
                    <TableRow key={w.id}>
                      <TableCell className="pl-6 font-semibold"><Link href={route('workshop.work-orders.show', w.id)} className="hover:underline">{w.vehicle}</Link></TableCell>
                      <TableCell className="max-w-64 truncate">{w.complaint ?? '–'}</TableCell>
                      <TableCell>{stamp(w.inAt, { year: false })}</TableCell>
                      <TableCell className="pr-6">{w.mechanics.length ? w.mechanics.join(', ') : <span className={WAITING}>Menunggu</span>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Barang tanpa harga beli</CardTitle>
              <CardDescription>HPP Rp 0: marginnya belum bisa dihitung. Isi harga beli di saldo awal atau catat pembeliannya.</CardDescription>
              <CardAction><Button variant="ghost" size="sm" render={<a href={itemsUrl} />}>Barang <ArrowRight /></Button></CardAction>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader><TableRow>
                  <TableHead className="pl-6">Barang</TableHead><TableHead className="text-right">Stok</TableHead><TableHead className="text-right">Terjual</TableHead><TableHead className="pr-6 text-right">Harga jual</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {zeroCost.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">Semua barang punya harga beli.</TableCell></TableRow>}
                  {zeroCost.map(i => (
                    <TableRow key={i.id}>
                      <TableCell className="max-w-56 truncate pl-6">{i.label}</TableCell>
                      <TableCell className="text-right tabular-nums">{num(i.onHand, 2)}</TableCell>
                      <TableCell className="text-right tabular-nums">{num(i.sold, 2)}</TableCell>
                      <TableCell className="pr-6 text-right tabular-nums">{rp(i.price)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </Section>

      <Section title="Periode" action={<PeriodPicker value={scope} periods={periods} onPick={q => router.get(location.pathname, q, { preserveScroll: true, preserveState: true })} />}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Penjualan" value={jt(k.sales)} note={`${k.orders} WO · jasa ${rp(k.services)}`} href={route('workshop.work-orders.index', { tab: 'done' })} />
          <Stat label="Margin barang" value={k.partMargin === null ? '–' : num(k.partMargin * 100, 1) + '%'} note={`dari ${rp(k.partSales)} penjualan barang yang HPP-nya ada`} />
          <Stat label="Terjual dengan HPP Rp 0" value={`${num(k.zeroLines)} baris`} note={`${rp(k.zeroSales)} penjualan tanpa harga beli`} tone={k.zeroLines ? 'warn' : undefined} />
        </div>
      </Section>
      <FetchedAt />
    </AppLayout>
  )
}
