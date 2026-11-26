import { Link } from '@inertiajs/react'
import { ArrowRight, Banknote, CircleCheck, Receipt, TrendingUp, TriangleAlert, Wrench } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { InfoTip } from '@/components/info-tip'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Co, OwnerLayout, Signed, Stat, useOwnerRoute } from './parts'
import { Aging, type AgingRow, BarRows, type FleetDay, FleetDays, type FleetRow, CompanyChart, TruckBoard } from './visuals'

type Company = { code: string; name: string; sales: number; margin: number; marginNote: string; receivable: number; overdue: number; potong: number }

type Props = {
  perCompany: Company[]
  intercompany: number
  hauling: { trips: number; tonnes: number; trucks: number; partner: number }
  lossTrucks: { truck: string; partner: string | null; profit: number }[]
  fuelOver: { truck: string; variance: number; liters: number }[]
  tolerance: number
  overdue: { company: string; contact: string; ic: boolean; docs: number; late: number; open: number }[]
  workshop: { zeroLines: number; zeroSales: number; open: number } | null
  overpriced: { label: string; buy: number; sell: number }[]
  unslipped: number
  fleet: FleetRow[]
  fleetDays: FleetDay[]
  periodId: number | null
  aging: AgingRow[]
  ages: Record<string, string>
}

const PAGE: Record<string, string> = { HL: 'owner.trucks', WS: 'owner.workshop', KT: 'owner.kantin' }

/** A chart's card: what it means (ⓘ), and "Detail" for all of it. */
function Panel({ title, explain, href, badge, className, children }: { title: string; explain: ReactNode; href?: string; badge?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">{title} <InfoTip>{explain}</InfoTip> {badge}</CardTitle>
        {href && <CardAction><Button variant="ghost" size="sm" render={<Link href={href} />}>Detail <ArrowRight /></Button></CardAction>}
      </CardHeader>
      <CardContent className="text-sm">{children}</CardContent>
    </Card>
  )
}

export default function OwnerIndex({ perCompany, intercompany, hauling, lossTrucks, fuelOver, tolerance, overdue, workshop, overpriced, unslipped, fleet, fleetDays, periodId, aging, ages }: Props) {
  const sum = (k: keyof Company) => perCompany.reduce((s, c) => s + (c[k] as number), 0)
  const [hl, ws, kt] = perCompany
  const to = useOwnerRoute()
  const [measure, setMeasure] = useState<'sales' | 'margin'>('sales')
  // data to put right: each count opens what has to be fixed
  const fixes = [
    ...(workshop ? [{ n: workshop.zeroLines, title: 'Sparepart terjual tanpa HPP', note: workshop.zeroLines ? `${rp(workshop.zeroSales)} terjual tanpa harga beli: margin bengkel terlalu tinggi.` : 'Semua sparepart yang terjual sudah ber-HPP.', href: to('owner.workshop') }] : []),
    { n: overpriced.length, title: 'Barang kantin: beli lebih mahal dari jual', note: overpriced.length ? overpriced.slice(0, 3).map(i => i.label).join(', ') + (overpriced.length > 3 ? `, +${overpriced.length - 3}` : '') : 'Tidak ada.', href: to('owner.kantin') },
    { n: unslipped ? rp(unslipped) : 0, title: 'Potongan tanpa slip', note: unslipped ? 'Orangnya tidak punya slip, settlement, komisi atau gaji di sini: perlu ditagih manual.' : 'Tidak ada.', href: to('owner.deductions') },
  ]

  return (
    <OwnerLayout title="Ringkasan" description="Tiga perusahaan dalam satu periode" active="Ikhtisar">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Banknote} label="Pendapatan 3 perusahaan" value={jt(sum('sales'))} href={to('owner.profit')}
          note={intercompany ? `termasuk ${jt(intercompany)} bengkel ke Hauling (antarperusahaan)` : 'tanpa transaksi antarperusahaan'} />
        <Stat icon={TrendingUp} label="Laba truk hauling" value={jt(hl.margin)} href={to('owner.trucks')} tone={hl.margin < 0 ? 'bad' : lossTrucks.length ? 'warn' : 'good'}
          note={<>{num(hauling.trips)} rit · {num(hauling.tonnes)} ton · {lossTrucks.length} truk rugi
            {hauling.partner !== 0 && <span className="block text-muted-foreground">termasuk truk mitra {jt(hauling.partner)}; di Laba Rugi itu bagian mitra</span>}</>} />
        <Stat icon={Wrench} label="Margin bengkel + kantin" value={jt(ws.margin + kt.margin)} href={to('owner.profit')} note={ws.sales + kt.sales ? 'penjualan − HPP' : 'belum ada penjualan di periode ini'} />
        <Stat icon={Receipt} label="Piutang terbuka · hari ini" value={jt(sum('receivable'))} href={to('owner.receivables')} tone={sum('overdue') ? 'bad' : 'good'}
          note={sum('overdue') ? `${jt(sum('overdue'))} lewat jatuh tempo` : 'belum ada yang lewat jatuh tempo'} />
      </div>

      <Panel title="Pendapatan dan laba per perusahaan" href={to('owner.profit')}
        explain={<>Periode terpilih. Pendapatan: penjualan tiap perusahaan, termasuk bengkel ke Hauling. Laba / margin: Hauling = laba truk setelah upah, solar, bengkel, biaya lain dan leasing; Bengkel dan Kantin = penjualan − HPP. Klik batang sebuah perusahaan untuk melihat barisnya di Laba Rugi.</>}>
        <Tabs value={measure} onValueChange={v => setMeasure(v as 'sales' | 'margin')} className="pb-2">
          <TabsList><TabsTrigger value="sales">Pendapatan</TabsTrigger><TabsTrigger value="margin">Laba / margin</TabsTrigger></TabsList>
        </Tabs>
        <CompanyChart data={perCompany} pick={measure} href={code => to('owner.profit', { co: code })} />
      </Panel>

      <div className="grid gap-5 xl:grid-cols-5">
        <Panel className="xl:col-span-3" title="Truk: hari dan laba" href={to('owner.trucks')} badge={lossTrucks.length > 0 && <Badge variant="destructive">{lossTrucks.length} rugi</Badge>}
          explain="Tiap truk: hari jalan, di bengkel dan nganggur di periode ini, lalu labanya setelah upah, solar, bengkel, biaya lain dan leasing. Klik truk untuk ceritanya.">
          <TruckBoard rows={fleet} periodId={periodId} />
        </Panel>
        <div className="grid content-start gap-5 xl:col-span-2">
          <Panel title="Hari truk" href={route('hauling.trucks.status', { company: 'HL', ...(periodId && { period: periodId }) })}
            explain="Semua truk × semua hari yang sudah lewat di periode ini. Jalan = ada ritase selesai hari itu; bengkel = work order masih terbuka."><FleetDays days={fleetDays} /></Panel>
          <Panel title={`Solar di atas toleransi ${pct(tolerance, 0, false)}`} href={to('owner.trucks')} badge={<Badge variant="secondary">{fuelOver.length}</Badge>}
            explain={`Truk yang solarnya di periode ini lebih dari ${pct(tolerance, 0, false)} di atas standar liter rutenya. Buka truk untuk melihat klaim solarnya.`}>
            <BarRows empty="Semua truk dalam toleransi." tone="bg-amber-500" items={fuelOver.slice(0, 8).map(t => ({ key: t.truck, left: t.truck, value: t.variance, right: `${pct(t.variance, 1)} · ${num(t.liters)} L`,
              href: route('hauling.fuel-claims.index', { company: 'HL', tab: 'all', q: t.truck }) }))} />
            {fuelOver.length > 8 && <p className="pt-1 text-xs text-muted-foreground">+{fuelOver.length - 8} truk lagi</p>}
          </Panel>
        </div>
      </div>

        <Panel title="Umur piutang" href={to('owner.receivables')} badge={<><Badge variant="outline">hari ini</Badge>{sum('overdue') > 0 && <Badge variant="destructive">{jt(sum('overdue'))} lewat</Badge>}</>}
          explain="Yang belum dibayar pelanggan hari ini, per perusahaan dan berapa lama lewat jatuh tempo. Tidak tergantung periode.">
          <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
          <Aging rows={aging} ages={ages} href={to('owner.receivables')} />
          <div><h3 className="pb-1 font-medium">Lewat jatuh tempo terbesar</h3>
          <BarRows empty="Tidak ada piutang lewat jatuh tempo." tone="bg-red-500" items={overdue.slice(0, 5).map(r => ({ key: `${r.company}|${r.contact}`, value: r.open, right: rp(r.open), href: to('owner.receivables', { cari: r.contact }),
            left: <><Co code={r.company} /> {r.contact}<span className="text-xs text-muted-foreground"> · {r.ic && 'antarperusahaan · '}{r.docs} dokumen, s.d. {r.late} hari</span></> }))} /></div>
          </div>
        </Panel>
        <Panel title="Perlu dibereskan" explain="Data yang membuat angka di sini keliru atau potongan yang tidak akan terpotong sendiri. Sparepart tanpa HPP: periode terpilih; yang lain: keadaan hari ini. Klik untuk membukanya.">
          <ul className="grid gap-3 lg:grid-cols-3">
            {fixes.map(f => (
              <li key={f.title}><Link href={f.href} className={cn('grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/60', f.n ? 'border-amber-300 dark:border-amber-700' : '')}>
                {f.n ? <TriangleAlert className="size-5 text-amber-600" /> : <CircleCheck className="size-5 text-emerald-600" />}
                <span><span className="flex justify-between gap-3 font-medium"><span>{f.title}</span><span className="tabular-nums">{f.n}</span></span><span className="block text-xs text-muted-foreground">{f.note}</span></span>
              </Link></li>
            ))}
          </ul>
          {workshop && <p className="pt-3 text-xs text-muted-foreground">{workshop.open} kendaraan masih di bengkel.</p>}
        </Panel>

      <Card className="gap-0 pb-0">
        <CardHeader className="pb-3">
          <CardTitle>Per perusahaan</CardTitle>
          <CardDescription>Hauling: laba truk setelah upah, solar, bengkel, biaya lain dan leasing. Bengkel dan kantin: penjualan − HPP. Piutang dan potong per hari ini.</CardDescription>
        </CardHeader>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Perusahaan</TableHead><TableHead className="text-right">Pendapatan</TableHead><TableHead className="text-right">Laba / margin</TableHead>
            <TableHead className="text-right">Piutang terbuka · hari ini</TableHead><TableHead className="text-right">Lewat jatuh tempo · hari ini</TableHead><TableHead className="pr-4 text-right">Potong terbuka · hari ini</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {perCompany.map(c => (
              <TableRow key={c.code}>
                <TableCell className="pl-4"><Link href={route(PAGE[c.code])} className="font-medium text-primary hover:underline">{c.name}</Link> <span className="text-xs text-muted-foreground">{c.marginNote}</span>
                  {c.code === 'HL' && hauling.partner !== 0 && <> <InfoTip label="Laba truk dan Laba Rugi">Termasuk truk mitra {jt(hauling.partner)}. Di Laba Rugi bagian itu milik mitra (lewat settlement), jadi laba Hauling di sana {jt(c.margin - hauling.partner)} sebelum gaji.</InfoTip></>}</TableCell>
                <TableCell className="text-right tabular-nums">{rp(c.sales)}</TableCell>
                <TableCell className="text-right"><Signed v={c.margin} /></TableCell>
                <TableCell className="text-right tabular-nums">{rp(c.receivable)}</TableCell>
                <TableCell className="text-right tabular-nums">{rp(c.overdue)}</TableCell>
                <TableCell className="pr-4 text-right tabular-nums">{rp(c.potong)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter><TableRow className="font-semibold">
            <TableCell className="pl-4">Total</TableCell>
            <TableCell className="text-right tabular-nums">{rp(sum('sales'))}</TableCell>
            <TableCell className="text-right"><Signed v={sum('margin')} /></TableCell>
            <TableCell className="text-right tabular-nums">{rp(sum('receivable'))}</TableCell>
            <TableCell className="text-right tabular-nums">{rp(sum('overdue'))}</TableCell>
            <TableCell className="pr-4 text-right tabular-nums">{rp(sum('potong'))}</TableCell>
          </TableRow></TableFooter>
        </Table>
      </Card>
    </OwnerLayout>
  )
}
