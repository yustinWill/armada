import { Link } from '@inertiajs/react'
import { ArrowRight, ChevronDown, ChevronRight } from 'lucide-react'
import { Fragment, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { OwnerLayout } from './parts'

type Section = 'pendapatan' | 'hpp' | 'beban'
/** who, amount, note, link: one record that adds up to a line (a truck, a work order, a day, a salary) and the page that opens it */
type Src = [string, number, string | null, string]
/** label, amount, how it is concluded, the company tab the row opens (Gabungan only), the records that add up to it */
type Line = [string, number, string?, string?, Src[]?]
type Pnl = Record<Section, [string, number][]> | null
type Props = {
  tab: string
  scopeQuery: Record<string, Record<string, string | number>>
  perCompany: { code: string; name: string; kind: string; pnl: Pnl; sources: Record<string, Src[]> }[]
  intercompany: number
}

const total = (lines: readonly (readonly [string, number, ...unknown[]])[]) => lines.reduce((s, l) => s + l[1], 0)
// by kind (HL, WS, KT); a second company of a kind is told apart by its code
const SHORT: Record<string, string> = { HL: 'Hauling', WS: 'Bengkel', KT: 'Kantin' }
const DETAIL: Record<string, string> = { HL: 'Rincian per truk', WS: 'Dasbor Bengkel', KT: 'Laba Rugi Kantin' }
const ELIMINATION = 'Tagihan Bengkel kita ke truk Hauling kita ada di pendapatan Bengkel dan di harga pokok Hauling. Dikeluarkan dari keduanya supaya tidak dihitung dua kali; labanya tidak berubah.'

/** How each line is concluded, by its name (the text before " (" ). */
const HOW: Record<string, string> = {
  'Pendapatan angkutan': 'Jumlah ongkos semua rit yang selesai di periode ini, semua truk.',
  'Upah sopir': 'Upah yang tercatat pada tiap rit selesai di periode ini.',
  'Solar': 'Klaim solar truk yang bertanggal di periode ini.',
  'Bengkel internal': 'Tagihan Bengkel kita (perusahaan Bengkel di aplikasi ini) untuk truk Hauling di periode ini. Bengkel mencatatnya sebagai pendapatan, jadi di Gabungan dieliminasi.',
  'Bengkel luar': 'Biaya bengkel di luar perusahaan kita yang dicatat pada truk di periode ini.',
  'Biaya lain truk': 'Biaya Lain yang dicatat pada truk di periode ini, selain bengkel.',
  'Leasing truk': 'Cicilan leasing tiap truk. Cicilan bulanan dihitung separuh di periode setengah bulan; periode yang sudah ditutup memakai angka saat ditutup.',
  'Bagian mitra': 'Laba truk milik mitra. Itu hak mitra lewat settlement, jadi dikeluarkan dari laba Hauling.',
  'Penjualan sparepart': 'Sparepart pada work order yang keluar dari bengkel di periode ini. Saldo awal dari Lark tidak ikut.',
  'Jasa servis': 'Jasa servis pada work order yang sama.',
  'HPP sparepart': 'Harga beli rata-rata bergerak dari sparepart yang terjual. Sparepart tanpa HPP membuat margin terlalu tinggi.',
  'Komisi mekanik': 'Komisi mekanik atas pekerjaan di periode ini.',
  'Penjualan kantin': 'Penjualan kasir ditambah total harian dari lembar kantin.',
  'HPP barang': 'Harga beli barang kantin yang terjual.',
  'Gaji karyawan': 'Gaji staf perusahaan ini di periode ini. Yang belum diposting dihitung dari perkiraan gaji pokok.',
  'Biaya operasional · ': 'Biaya Operasional jenis ini yang dicatat Kepala atau Akuntan, bertanggal di periode ini.',
}
const SUBTOTAL: Record<string, string> = {
  'Total pendapatan': 'Jumlah semua baris pendapatan di atas.',
  'Total harga pokok': 'Jumlah semua baris harga pokok di atas.',
  'Laba kotor': 'Total pendapatan − Total harga pokok.',
  'Total beban': 'Jumlah semua baris beban di atas.',
  'Laba bersih': 'Laba kotor − Total beban.',
}

const name = (label: string) => label.replace(/ \(.*$/, '')
const howOf = (label: string) => HOW[name(label)] ?? HOW[Object.keys(HOW).find(k => label.startsWith(k)) ?? '']

/** Combined: each company's subtotals as lines, the workshop's sales to hauling taken out of both revenue and cost. */
function combined(perCompany: Props['perCompany'], ic: number): Record<Section, Line[]> {
  const HOW_CO: Record<Section, Record<string, string>> = {
    pendapatan: { HL: 'Ongkos angkut semua rit selesai.', WS: 'Penjualan sparepart + jasa servis.', KT: 'Penjualan kasir + lembar harian kantin.' },
    hpp: { HL: 'Upah sopir + solar + bengkel (internal dan luar) + biaya lain truk.', WS: 'HPP sparepart yang terjual.', KT: 'HPP barang yang terjual.' },
    beban: { HL: 'Leasing truk + bagian mitra + gaji karyawan.', WS: 'Komisi mekanik + Biaya Operasional + gaji karyawan.', KT: 'Biaya Operasional + gaji karyawan.' },
  }
  const short = (c: Props['perCompany'][number]) => SHORT[c.kind] + (perCompany.filter(o => o.kind === c.kind).length > 1 ? ` · ${c.code}` : '')
  const of = (key: Section) => perCompany.map(c => [short(c), total(c.pnl?.[key] ?? []), HOW_CO[key][c.kind], c.code] as Line)
  const elim: Line[] = [['Eliminasi bengkel → hauling', -ic, ELIMINATION, undefined, perCompany.filter(c => c.kind === 'HL').flatMap(c => c.sources['Bengkel internal'] ?? []).map(([w, v, n, h]) => [w, -v, n, h] as Src)]]
  return { pendapatan: [...of('pendapatan'), ...elim], hpp: [...of('hpp'), ...elim], beban: of('beban') }
}

function Statement({ pnl, onOpen }: { pnl: Record<Section, Line[]>; onOpen?: (code: string) => void }) {
  const [shown, setShown] = useState<string[]>([])
  const sub = (key: Section) => total(pnl[key])
  const gross = sub('pendapatan') - sub('hpp')
  const row = (label: string, v: number, kind: 'line' | 'sub' | 'result', how?: string, go?: string, src?: Src[], id = label) => {
    const open = !!src && shown.includes(id)
    return (
      <Fragment key={id}>
        <TableRow className={cn(kind === 'sub' && 'font-semibold', kind === 'result' && 'bg-muted/40 font-semibold')}>
          <TableCell className={cn('whitespace-normal', kind === 'line' ? 'pl-8' : 'pl-4')}>
            {go && onOpen
              ? <button type="button" onClick={() => onOpen(go)} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">{label} <ArrowRight className="size-3.5" /></button>
              : src
                ? // on a phone the count goes under the label, which kept only a sliver of the row beside it (user, 2026-12-19)
                  <button type="button" aria-expanded={open} onClick={() => setShown(open ? shown.filter(x => x !== id) : [...shown, id])} className="inline-flex flex-wrap items-center gap-x-1 text-left hover:underline">
                    {open ? <ChevronDown className="size-3.5 shrink-0" /> : <ChevronRight className="size-3.5 shrink-0" />}<span>{label}</span>
                    <span className="w-full pl-[1.125rem] text-xs font-normal text-muted-foreground sm:w-auto sm:pl-0">{src.length} {open ? 'catatan' : 'catatan, klik untuk membuka'}</span>
                  </button>
                : label}
            {how && <span className="block max-w-prose text-xs font-normal text-muted-foreground">{how}</span>}
          </TableCell>
          <TableCell className={cn('pr-4 text-right align-top tabular-nums', v < 0 && kind !== 'line' && 'text-red-600')}>{rp(v)}</TableCell>
        </TableRow>
        {open && src.map(([who, amount, note, href], i) => (
          <TableRow key={i} className="bg-muted/20 text-xs hover:bg-muted/20">
            <TableCell className="py-1.5 pl-14 whitespace-normal"><Link href={href} className="font-medium text-primary hover:underline">{who}</Link>{note && <span className="text-muted-foreground"> · {note}</span>}</TableCell>
            <TableCell className={cn('py-1.5 pr-4 text-right tabular-nums', amount < 0 && 'text-red-600')}>{rp(amount)}</TableCell>
          </TableRow>
        ))}
        {open && <TableRow className="bg-muted/20 text-xs font-medium hover:bg-muted/20">
          <TableCell className="py-1.5 pl-14">Jumlah {label}</TableCell>
          <TableCell className="py-1.5 pr-4 text-right tabular-nums">{rp(src.reduce((s, r) => s + r[1], 0))}</TableCell>
        </TableRow>}
      </Fragment>
    )
  }
  const section = (title: string, key: Section) => pnl[key].length ? [
    <TableRow key={title}><TableCell colSpan={2} className="pt-4 pl-4 text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</TableCell></TableRow>,
    ...pnl[key].map(([label, v, how, go, src]) => row(label, v, 'line', how, go, src, `${key}:${label}`)),
    row(`Total ${title.toLowerCase()}`, sub(key), 'sub', SUBTOTAL[`Total ${title.toLowerCase()}`]),
  ] : []

  return (
    <Card className="gap-0 py-0">
      <Table>
        <TableHeader className="bg-muted/50"><TableRow>
          <TableHead className="pl-4">Akun dan cara angkanya dihitung</TableHead>
          <TableHead className="pr-4 text-right">Jumlah</TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {section('Pendapatan', 'pendapatan')}
          {section('Harga pokok', 'hpp')}
          {row('Laba kotor', gross, 'result', SUBTOTAL['Laba kotor'])}
          {section('Beban', 'beban')}
          {row('Laba bersih', gross - sub('beban'), 'result', SUBTOTAL['Laba bersih'])}
        </TableBody>
      </Table>
    </Card>
  )
}

export default function OwnerProfit({ perCompany, intercompany, tab: initial, scopeQuery }: Props) {
  const [tab, setTab] = useState(initial)
  const company = perCompany.find(c => c.code === tab)
  // the company's own page, on the same period (user, 2026-11-26: one page per topic)
  const withPeriod = (code: string) => scopeQuery[code]
  const detailUrl = (c: { code: string; kind: string }) => c.kind === 'HL' ? route('hauling.trucks.status', { company: c.code, tampil: 'laba', ...withPeriod(c.code) })
    : c.kind === 'KT' ? route('kantin.profit.index', { company: c.code, ...withPeriod(c.code) }) : route('dashboard', { company: c.code, ...withPeriod(c.code) })
  const lines = company
    ? company.pnl && Object.fromEntries((['pendapatan', 'hpp', 'beban'] as Section[]).map(k => [k, company.pnl![k].map(([l, v]) => [l, v, howOf(l), undefined, company.sources[name(l)]] as Line)])) as Record<Section, Line[]>
    : perCompany.some(c => c.pnl) ? combined(perCompany, intercompany) : null

  return (
    <OwnerLayout title="Laba Rugi" active="Ikhtisar">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={tab} onValueChange={v => setTab(String(v))} className="min-w-0 max-w-full">
          <TabsList className="no-scrollbar max-w-full justify-start overflow-x-auto">
            <TabsTrigger value="ALL">Gabungan</TabsTrigger>
            {perCompany.map(c => <TabsTrigger key={c.code} value={c.code}>{c.name}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        {company && <Button variant="ghost" size="sm" render={<Link href={detailUrl(company)} />}>{DETAIL[company.kind]} <ArrowRight /></Button>}
      </div>
      {lines ? <Statement key={tab} pnl={lines} onOpen={setTab} /> : <p className="text-muted-foreground">Belum ada data di periode ini.</p>}
    </OwnerLayout>
  )
}
