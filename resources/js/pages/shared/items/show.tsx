import { Link, router } from '@inertiajs/react'
import { AlertTriangle, ArrowLeft, Pencil } from 'lucide-react'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Paginated } from '@/types'
import { isLow } from './index'
import { ItemForm, type ItemOptions, type ItemRow } from './item-form'
import { useCan } from '@/lib/can'

type Movement = {
  id: number; date: string; source: string; note: string | null; href: string | null
  qty: number; unitCost: number; balanceQty: number; balanceValue: number; avg: number | null
}
type Props = {
  item: ItemRow & { kindLabel: string }
  movements: Paginated<Movement>
  filters: { source: string | null; q: string; sort: string | null; dir: string | null }
  sources: Record<string, string>
  options: ItemOptions
}

export default function StockCard({ item: i, movements, filters, sources, options }: Props) {
  const can = useCan()
  const [editing, setEditing] = useState(false)
  const sourceItems = [{ value: '', label: 'Semua sumber' }, ...Object.entries(sources).map(([value, label]) => ({ value, label }))]
  const noCost = i.kind !== 'service' && i.buyPrice === 0 && i.avg === 0

  const columns: Column<Movement>[] = [
    { key: 'date', label: 'Tanggal', sortable: true },
    { key: 'source', label: 'Sumber', render: m => <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium">{sources[m.source] ?? m.source}</span> },
    { key: 'note', label: 'Dokumen', render: m => (m.href ? <Link href={m.href} className="font-mono text-xs underline-offset-2 hover:underline">{m.note}</Link> : <span className="text-muted-foreground">{m.note ?? '–'}</span>) },
    { key: 'in', label: 'Masuk', align: 'right', render: m => (m.qty > 0 ? num(m.qty, 2) : '') },
    { key: 'out', label: 'Keluar', align: 'right', render: m => (m.qty < 0 ? num(-m.qty, 2) : '') },
    { key: 'unitCost', label: 'Harga pokok', align: 'right', render: m => rp(m.unitCost) },
    { key: 'balanceQty', label: 'Saldo', align: 'right', render: m => <span className="font-semibold">{num(m.balanceQty, 2)}</span> },
    { key: 'avg', label: 'HPP rata-rata', align: 'right', render: m => rp(m.avg) },
    { key: 'balanceValue', label: 'Nilai saldo', align: 'right', render: m => rp(m.balanceValue) },
  ]

  return (
    <AppLayout title={`Kartu stok ${i.label}`} active="Persediaan" description="Setiap mutasi dengan saldo berjalan; barang keluar dinilai pada HPP rata-rata sampai tanggalnya."
      actions={<>
        <Button variant="ghost" render={<Link href={route('shared.items.index')} />}><ArrowLeft /> Barang & Stok</Button>
        {can('entry') && <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Ubah</Button>}
      </>}>
      <Card size="sm" className="mb-5">
        <CardContent className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ['Jenis', i.kindLabel],
            ['Stok', `${num(i.onHand, 2)} ${i.unit}`],
            ['Stok minimum', `${num(i.minStock, 2)} ${i.unit}`],
            ['HPP rata-rata', rp(i.avg)],
            ['Nilai stok', rp(i.stockValue)],
            ['Harga jual', rp(i.sellPrice)],
          ].map(([label, value]) => (
            <div key={label}>
              <div className="text-xs text-muted-foreground">{label}</div>
              <div className={cn('tabular-nums', label === 'Stok' && isLow(i) && 'font-semibold text-destructive')}>{value}</div>
            </div>
          ))}
          {noCost && (
            <div className="flex items-center gap-2 text-sm text-amber-700 sm:col-span-3 lg:col-span-6 dark:text-amber-300">
              <AlertTriangle className="size-4" /> Harga beli belum ada: HPP Rp 0 sampai ada pembelian.
            </div>
          )}
        </CardContent>
      </Card>

      <DataTable
        rows={movements}
        columns={columns}
        filters={filters}
        searchPlaceholder="Cari dokumen…"
        toolbar={
          <Select items={sourceItems} value={filters.source ?? ''}
            onValueChange={v => router.get(location.pathname, { ...filters, page: undefined, source: String(v) || undefined }, { preserveState: true, preserveScroll: true, replace: true })}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>{sourceItems.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
          </Select>
        }
        empty="Belum ada mutasi stok."
      />
      {editing && <ItemForm item={i} options={options} onClose={() => setEditing(false)} />}
    </AppLayout>
  )
}
