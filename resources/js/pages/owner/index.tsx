import { Link } from '@inertiajs/react'
import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { jt, num, pct, rp } from '@/lib/format'
import { Co, OwnerLayout, Signed, Stat } from './parts'

type Company = { code: string; name: string; sales: number; margin: number; marginNote: string; receivable: number; overdue: number; potong: number }

type Props = {
  perCompany: Company[]
  intercompany: number
  hauling: { trips: number; tonnes: number; trucks: number }
  lossTrucks: { truck: string; partner: string | null; profit: number }[]
  fuelOver: { truck: string; variance: number; liters: number }[]
  tolerance: number
  overdue: { company: string; contact: string; ic: boolean; docs: number; late: number; open: number }[]
  workshop: { zeroLines: number; zeroSales: number; open: number } | null
  overpriced: { label: string; buy: number; sell: number }[]
  unslipped: number
}

const PAGE: Record<string, string> = { HL: 'owner.trucks', WS: 'owner.workshop', KT: 'owner.kantin' }

function Attention({ title, count, tone, href, children }: { title: string; count: ReactNode; tone: 'bad' | 'warn'; href: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">{title} <Badge variant={tone === 'bad' ? 'destructive' : 'secondary'}>{count}</Badge></CardTitle>
        <CardAction><Button variant="ghost" size="sm" render={<Link href={href} />}>Detail <ArrowRight /></Button></CardAction>
      </CardHeader>
      <CardContent className="text-sm">{children}</CardContent>
    </Card>
  )
}

function Lines({ items, empty }: { items: [ReactNode, ReactNode][]; empty: string }) {
  if (!items.length) return <p className="text-muted-foreground">{empty}</p>
  return (
    <ul className="divide-y">
      {items.map(([left, right], i) => <li key={i} className="flex justify-between gap-3 py-1.5"><span>{left}</span><span className="text-right tabular-nums">{right}</span></li>)}
    </ul>
  )
}

export default function OwnerIndex({ perCompany, intercompany, hauling, lossTrucks, fuelOver, tolerance, overdue, workshop, overpriced, unslipped }: Props) {
  const sum = (k: keyof Company) => perCompany.reduce((s, c) => s + (c[k] as number), 0)
  const [hl, ws, kt] = perCompany

  return (
    <OwnerLayout title="Ringkasan" description="Tiga perusahaan dalam satu periode" active="Ikhtisar">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Pendapatan 3 perusahaan" value={jt(sum('sales'))}
          note={intercompany ? `termasuk ${jt(intercompany)} bengkel ke Hauling (antarperusahaan)` : 'tanpa transaksi antarperusahaan'} />
        <Stat label="Laba truk hauling" value={jt(hl.margin)} tone={hl.margin < 0 ? 'bad' : lossTrucks.length ? 'warn' : 'good'}
          note={`${num(hauling.trips)} rit · ${num(hauling.tonnes)} ton · ${lossTrucks.length} truk rugi`} />
        <Stat label="Margin bengkel + kantin" value={jt(ws.margin + kt.margin)} note={ws.sales + kt.sales ? 'penjualan − HPP' : 'belum ada penjualan di periode ini'} />
        <Stat label="Piutang terbuka" value={jt(sum('receivable'))} tone={sum('overdue') ? 'bad' : 'good'}
          note={sum('overdue') ? `${jt(sum('overdue'))} lewat jatuh tempo` : 'belum ada yang lewat jatuh tempo'} />
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Attention title="Truk rugi" count={lossTrucks.length} tone="bad" href={route('owner.trucks')}>
          <Lines empty="Tidak ada truk rugi." items={lossTrucks.slice(0, 8).map(t => [
            <>{t.truck} {t.partner && <span className="text-xs text-muted-foreground">· {t.partner}</span>}</>, <Signed v={t.profit} />,
          ])} />
          {lossTrucks.length > 8 && <p className="pt-1 text-xs text-muted-foreground">+{lossTrucks.length - 8} truk lagi</p>}
        </Attention>
        <Attention title={`Solar di atas toleransi ${pct(tolerance, 0, false)}`} count={fuelOver.length} tone="warn" href={route('owner.trucks')}>
          <Lines empty="Semua truk dalam toleransi." items={fuelOver.slice(0, 8).map(t => [t.truck, `${pct(t.variance, 1)} · ${num(t.liters)} L`])} />
          {fuelOver.length > 8 && <p className="pt-1 text-xs text-muted-foreground">+{fuelOver.length - 8} truk lagi</p>}
        </Attention>
        <Attention title="Piutang lewat jatuh tempo" count={rp(overdue.reduce((s, r) => s + r.open, 0))} tone="bad" href={route('owner.receivables')}>
          <Lines empty="Tidak ada piutang lewat jatuh tempo." items={overdue.slice(0, 8).map(r => [
            <><Co code={r.company} /> {r.contact}{r.ic && <span className="text-xs text-muted-foreground"> · antarperusahaan</span>}
              <div className="text-xs text-muted-foreground">{r.docs} dokumen · s.d. {r.late} hari</div></>,
            rp(r.open),
          ])} />
        </Attention>
        {workshop && (
          <Attention title="Bengkel: sparepart tanpa HPP" count={workshop.zeroLines} tone="warn" href={route('owner.workshop')}>
            <p>{workshop.zeroLines
              ? `${workshop.zeroLines} baris sparepart (${rp(workshop.zeroSales)}) terjual dengan HPP nol karena barangnya belum punya harga beli, jadi margin bengkel terlalu tinggi.`
              : 'Semua sparepart yang terjual di periode ini sudah ber-HPP.'}</p>
            <p className="pt-2 text-muted-foreground">{workshop.open} kendaraan masih di bengkel.</p>
          </Attention>
        )}
        <Attention title="Kantin: harga beli > harga jual" count={overpriced.length} tone="warn" href={route('owner.kantin')}>
          <Lines empty="Tidak ada." items={overpriced.slice(0, 6).map(i => [i.label, `${rp(i.buy)} / ${rp(i.sell)}`])} />
          {overpriced.length > 0 && <p className="pt-1 text-xs text-muted-foreground">Biasanya harga beli per pak, jual per pcs.</p>}
        </Attention>
        <Attention title="Potongan tanpa slip" count={rp(unslipped)} tone="warn" href={route('owner.deductions')}>
          <p>Potong terbuka atas orang yang bukan sopir, mitra atau mekanik: tidak ada slip yang akan menettonya, jadi perlu ditagih manual.</p>
        </Attention>
      </div>

      <Card className="gap-0 pb-0">
        <CardHeader className="pb-3">
          <CardTitle>Per perusahaan</CardTitle>
          <CardDescription>Hauling: laba truk setelah upah, solar, bengkel, biaya lain dan leasing. Bengkel dan kantin: penjualan − HPP. Piutang dan potong per hari ini.</CardDescription>
        </CardHeader>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Perusahaan</TableHead><TableHead className="text-right">Pendapatan</TableHead><TableHead className="text-right">Laba / margin</TableHead>
            <TableHead className="text-right">Piutang terbuka</TableHead><TableHead className="text-right">Lewat jatuh tempo</TableHead><TableHead className="pr-4 text-right">Potong terbuka</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {perCompany.map(c => (
              <TableRow key={c.code}>
                <TableCell className="pl-4"><Link href={route(PAGE[c.code])} className="font-medium text-primary hover:underline">{c.name}</Link> <span className="text-xs text-muted-foreground">{c.marginNote}</span></TableCell>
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
