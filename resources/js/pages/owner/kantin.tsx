import { jt, num, pct, rp } from '@/lib/format'
import { type Col, OwnerLayout, ReportTable, Stat } from './parts'

type Total = { days: number; count: number; amount: number; hpp: number; margin: number }
type Props = {
  summary: (Total & { period: string }) | null
  owing: { label: string; credit: number }[]
  overpriced: { label: string; buy: number; sell: number }[]
}

export default function OwnerKantin({ summary: s, owing, overpriced }: Props) {
  const owingCols: Col<Props['owing'][number]>[] = [
    { key: 'label', label: 'Pelanggan', className: 'font-medium' },
    { key: 'credit', label: 'Kredit', num: true, total: true, cell: r => rp(r.credit) },
  ]
  const priceCols: Col<Props['overpriced'][number]>[] = [
    { key: 'label', label: 'Barang', className: 'font-medium' },
    { key: 'buy', label: 'Harga beli', num: true, cell: r => rp(r.buy) },
    { key: 'sell', label: 'Harga jual', num: true, cell: r => rp(r.sell) },
  ]
  const owed = owing.reduce((t, r) => t + r.credit, 0)

  return (
    <OwnerLayout title="Kantin" active="Bengkel & Kantin" description="Penjualan kasir ditambah total harian dari sheet; HPP rata-rata bergerak.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Penjualan" value={s ? jt(s.amount) : '–'} href={route('kantin.sales.index', { company: 'KT' })} note={s ? `${num(s.count)} nota · ${s.days} hari` : 'kantin belum punya periode ini'} />
        <Stat label="Laba kotor" value={s ? jt(s.margin) : '–'} href={route('kantin.profit.index', { company: 'KT' })} note={s?.amount ? `margin ${pct(s.margin / s.amount, 1, false)}` : undefined} />
        <Stat label="Masih berutang · hari ini" value={rp(owed)} href={route('kantin.debts.index', { company: 'KT' })} note={`${owing.length} orang · kredit belum dibayar`} />
        <Stat label="Harga beli > jual" value={overpriced.length} href={route('shared.items.index', { company: 'KT' })} note="cek satuan beli vs jual" tone={overpriced.length ? 'warn' : undefined} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="grid content-start gap-2">
          <h2 className="text-lg font-semibold">Siapa berutang</h2>
          <ReportTable cols={owingCols} rows={owing} search="Cari nama…" empty="Tidak ada yang berutang." />
        </div>
        <div className="grid content-start gap-2">
          <h2 className="text-lg font-semibold">Harga beli di atas harga jual</h2>
          <ReportTable cols={priceCols} rows={overpriced} search="Cari barang…" empty="Tidak ada." />
        </div>
      </div>
    </OwnerLayout>
  )
}
