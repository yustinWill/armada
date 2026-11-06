import { Link, router } from '@inertiajs/react'
import { AlertTriangle, FileText, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Paginated } from '@/types'
import { ItemForm, type ItemOptions, type ItemRow } from './item-form'
import { useCan } from '@/lib/can'

type Props = {
  items: Paginated<ItemRow>
  stockValue: number | null
  filters: { kind: string | null; flag: string | null; q: string; sort: string | null; dir: string | null }
  options: ItemOptions
}

export const isLow = (i: ItemRow) => i.kind !== 'service' && i.onHand <= i.minStock

export default function Items({ items, stockValue, filters, options }: Props) {
  const can = useCan()
  const [editing, setEditing] = useState<ItemRow | 'new' | null>(null)
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })
  const kindItems = [{ value: '', label: 'Semua jenis' }, ...Object.entries(options.kinds).map(([value, label]) => ({ value, label }))]

  const costs = can('reports')
  const columns: Column<ItemRow>[] = [
    { key: 'code', label: 'Kode', sortable: true, render: i => <span className="font-mono text-xs text-muted-foreground">{i.code}</span> },
    { key: 'name', label: 'Nama', sortable: true, render: i => costs ? <Link href={route('shared.items.show', i.id)} className="font-medium underline-offset-2 hover:underline">{i.name}</Link> : <span className="font-medium">{i.name}</span> },
    { key: 'kind', label: 'Jenis', className: 'text-muted-foreground', render: i => options.kinds[i.kind] ?? i.kind },
    {
      key: 'on_hand', label: 'Stok', align: 'right', sortable: true,
      render: i => i.kind === 'service' ? '–' : <span className={cn(isLow(i) && 'font-semibold text-destructive')}>{num(i.onHand, 2)} <span className="text-xs font-normal text-muted-foreground">{i.unit}</span></span>,
    },
    ...(!costs ? [] : [{
      key: 'avg', label: 'HPP rata-rata', align: 'right' as const,
      render: (i: ItemRow) => i.kind === 'service' ? '–' : i.avg > 0 ? rp(i.avg) : (
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex items-center gap-1 font-medium text-amber-600" />}><AlertTriangle className="size-3.5" /> Rp 0</TooltipTrigger>
          <TooltipContent>Harga beli belum ada: HPP Rp 0 sampai ada pembelian.</TooltipContent>
        </Tooltip>
      ),
    }, { key: 'stock_value', label: 'Nilai stok', align: 'right' as const, sortable: true, render: (i: ItemRow) => (i.kind === 'service' ? '–' : rp(i.stockValue)) }]),
    { key: 'sell_price', label: 'Harga jual', align: 'right', sortable: true, render: i => rp(i.sellPrice) },
  ]

  return (
    <AppLayout title="Barang & Stok" active="Persediaan" description={costs ? <>Stok dan HPP rata-rata bergerak dari kartu stok. Nilai seluruh stok <b className="text-foreground">{rp(stockValue ?? 0)}</b>.</> : 'Stok dan harga jual.'}
      actions={can('entry') && <Button onClick={() => setEditing('new')}><Plus /> Tambah barang</Button>}>
      <DataTable
        rows={items}
        columns={columns}
        filters={filters}
        searchPlaceholder="Cari kode, nama…"
        toolbar={<>
          <Tabs value={filters.flag ?? ''} onValueChange={v => reload({ flag: String(v) || undefined })}>
            <TabsList>
              <TabsTrigger value="">Semua</TabsTrigger>
              <TabsTrigger value="low">Di bawah minimum</TabsTrigger>
              {costs && <TabsTrigger value="no_cost">Harga beli belum ada</TabsTrigger>}
            </TabsList>
          </Tabs>
          <Select items={kindItems} value={filters.kind ?? ''} onValueChange={v => reload({ kind: String(v) || undefined })}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>{kindItems.map(k => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
          </Select>
        </>}
        empty={filters.flag === 'low' ? 'Semua stok di atas minimum.' : filters.flag === 'no_cost' ? 'Semua barang sudah punya harga beli.' : undefined}
        actions={i => <>
          {costs && i.kind !== 'service' && <Button size="sm" variant="outline" render={<Link href={route('shared.items.show', i.id)} />}><FileText /> Kartu stok</Button>}
          {can('entry') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(i)}><Pencil /></Button>}
        </>}
      />
      {editing && <ItemForm item={editing === 'new' ? null : editing} options={options} onClose={() => setEditing(null)} />}
    </AppLayout>
  )
}
