import { Link } from '@inertiajs/react'
import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { InfoTip } from '@/components/info-tip'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { jt, num, pct, rp } from '@/lib/format'
import { Co, OwnerLayout, Signed, Stat, useOwnerRoute } from './parts'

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
}

const PAGE: Record<string, string> = { HL: 'owner.trucks', WS: 'owner.workshop', KT: 'owner.kantin' }

/** Something to look at: what it means (ⓘ), the worst rows (each opens its own detail), and "Detail" for all. */
function Attention({ title, count, tone, href, explain, children }: { title: string; count: ReactNode; tone: 'bad' | 'warn'; href: string; explain: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">{title} <InfoTip>{explain}</InfoTip> <Badge variant={tone === 'bad' ? 'destructive' : 'secondary'}>{count}</Badge></CardTitle>
        <CardAction><Button variant="ghost" size="sm" render={<Link href={href} />}>Detail <ArrowRight /></Button></CardAction>
      </CardHeader>
      <CardContent className="text-sm">{children}</CardContent>
    </Card>
  )
}

/** Rows of [left, right, href]; `head` captions the two columns, so a bare number says what it is. */
function Lines({ items, empty, head }: { items: [ReactNode, ReactNode, string][]; empty: string; head: [string, string] }) {
  if (!items.length) return <p className="text-muted-foreground">{empty}</p>
  return (
    <ul className="divide-y">
      <li className="flex justify-between gap-3 pb-1 text-xs text-muted-foreground"><span>{head[0]}</span><span>{head[1]}</span></li>
      {items.map(([left, right, href], i) => (
        <li key={i}>
          <Link href={href} className="-mx-2 flex justify-between gap-3 rounded-md px-2 py-1.5 hover:bg-muted/60">
            <span>{left}</span><span className="text-right tabular-nums">{right}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default function OwnerIndex({ perCompany, intercompany, hauling, lossTrucks, fuelOver, tolerance, overdue, workshop, overpriced, unslipped }: Props) {
  const sum = (k: keyof Company) => perCompany.reduce((s, c) => s + (c[k] as number), 0)
  const [hl, ws, kt] = perCompany
  const to = useOwnerRoute()

  return (
    <OwnerLayout title="Ringkasan" description="Tiga perusahaan dalam satu periode" active="Ikhtisar">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Pendapatan 3 perusahaan" value={jt(sum('sales'))} href={to('owner.profit')}
          note={intercompany ? `termasuk ${jt(intercompany)} bengkel ke Hauling (antarperusahaan)` : 'tanpa transaksi antarperusahaan'} />
        <Stat label="Laba truk hauling" value={jt(hl.margin)} href={to('owner.trucks')} tone={hl.margin < 0 ? 'bad' : lossTrucks.length ? 'warn' : 'good'}
          note={<>{num(hauling.trips)} rit · {num(hauling.tonnes)} ton · {lossTrucks.length} truk rugi
            {hauling.partner !== 0 && <span className="block text-muted-foreground">termasuk truk mitra {jt(hauling.partner)}; di Laba Rugi itu bagian mitra</span>}</>} />
        <Stat label="Margin bengkel + kantin" value={jt(ws.margin + kt.margin)} href={to('owner.profit')} note={ws.sales + kt.sales ? 'penjualan − HPP' : 'belum ada penjualan di periode ini'} />
        <Stat label="Piutang terbuka" value={jt(sum('receivable'))} href={to('owner.receivables')} tone={sum('overdue') ? 'bad' : 'good'}
          note={sum('overdue') ? `${jt(sum('overdue'))} lewat jatuh tempo` : 'belum ada yang lewat jatuh tempo'} />
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <Attention title="Truk rugi" count={lossTrucks.length} tone="bad" href={to('owner.trucks')}
          explain="Truk yang pendapatan ritasenya di periode ini kurang dari upah sopir, solar, bengkel, biaya lain dan leasingnya.">
          <Lines empty="Tidak ada truk rugi." head={['Truk · pemilik', 'Laba periode ini']} items={lossTrucks.slice(0, 8).map(t => [
            <>{t.truck} {t.partner && <span className="text-xs text-muted-foreground">· {t.partner}</span>}</>, <Signed v={t.profit} />,
            to('owner.trucks', { cari: t.truck }),
          ])} />
          {lossTrucks.length > 8 && <p className="pt-1 text-xs text-muted-foreground">+{lossTrucks.length - 8} truk lagi</p>}
        </Attention>
        <Attention title={`Solar di atas toleransi ${pct(tolerance, 0, false)}`} count={fuelOver.length} tone="warn" href={to('owner.trucks')}
          explain={`Truk yang solarnya di periode ini lebih dari ${pct(tolerance, 0, false)} di atas standar liter rutenya. Buka truk untuk melihat klaim solarnya.`}>
          <Lines empty="Semua truk dalam toleransi." head={['Truk', 'Di atas standar · kelebihan']} items={fuelOver.slice(0, 8).map(t => [
            t.truck, `${pct(t.variance, 1)} · ${num(t.liters)} L`, route('hauling.fuel-claims.index', { company: 'HL', tab: 'all', q: t.truck }),
          ])} />
          {fuelOver.length > 8 && <p className="pt-1 text-xs text-muted-foreground">+{fuelOver.length - 8} truk lagi</p>}
        </Attention>
        <Attention title="Piutang lewat jatuh tempo" count={rp(overdue.reduce((s, r) => s + r.open, 0))} tone="bad" href={to('owner.receivables')}
          explain="Tagihan yang belum dibayar padahal jatuh temponya sudah lewat, per pelanggan dan perusahaan yang menagih. Buka untuk melihat dokumennya.">
          <Lines empty="Tidak ada piutang lewat jatuh tempo." head={['Perusahaan · pelanggan', 'Belum dibayar']} items={overdue.slice(0, 8).map(r => [
            <><Co code={r.company} /> {r.contact}{r.ic && <span className="text-xs text-muted-foreground"> · antarperusahaan</span>}
              <div className="text-xs text-muted-foreground">{r.docs} dokumen · terlambat s.d. {r.late} hari</div></>,
            rp(r.open), to('owner.receivables', { cari: r.contact }),
          ])} />
        </Attention>
        {workshop && (
          <Attention title="Bengkel: sparepart tanpa HPP" count={workshop.zeroLines} tone="warn" href={to('owner.workshop')}
            explain="Sparepart yang terjual tanpa harga beli: HPP-nya nol, jadi margin bengkel tampak lebih tinggi dari sebenarnya.">
            <p>{workshop.zeroLines
              ? `${workshop.zeroLines} baris sparepart (${rp(workshop.zeroSales)}) terjual dengan HPP nol karena barangnya belum punya harga beli, jadi margin bengkel terlalu tinggi.`
              : 'Semua sparepart yang terjual di periode ini sudah ber-HPP.'}</p>
            <p className="pt-2 text-muted-foreground">{workshop.open} kendaraan masih di bengkel.</p>
          </Attention>
        )}
        <Attention title="Kantin: harga beli > harga jual" count={overpriced.length} tone="warn" href={to('owner.kantin')}
          explain="Barang yang tercatat dibeli lebih mahal dari harga jualnya, biasanya harga beli per pak/dus dicatat per pcs. Buka barang untuk memperbaiki.">
          <Lines empty="Tidak ada." head={['Barang', 'Beli / jual']} items={overpriced.slice(0, 6).map(i => [
            i.label, `${rp(i.buy)} / ${rp(i.sell)}`, route('shared.items.index', { company: 'KT', q: i.label.match(/^\[([^\]]+)\]/)?.[1] ?? i.label }),
          ])} />
        </Attention>
        <Attention title="Potongan tanpa slip" count={rp(unslipped)} tone="warn" href={to('owner.deductions')}
          explain="Potongan terbuka atas orang yang tidak punya slip sopir, settlement mitra, komisi atau gaji di sini: tidak akan terpotong otomatis.">
          <p className="text-muted-foreground">{unslipped ? 'Perlu ditagih manual; Detail berisi daftar orangnya.' : 'Tidak ada.'}</p>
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
