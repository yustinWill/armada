// What the Kantin pages share. Not a page: nothing renders 'kantin/parts'.
import { Link, router, usePage } from '@inertiajs/react'
import { AlertTriangle, ArrowRight, ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { SharedProps } from '@/types'
import { type LegendItem } from '@/components/status-legend'

/** A sale as SaleController::row sends it. */
export type SaleRow = {
  id: number; number: string; date: string; dateLabel: string; buyer: string | null; items: string
  payment: Payment; status: string; total: number; hpp?: number
}

/** The kantin records only these; a pay run decides whether kredit is deducted from pay. */
export type Payment = 'cash' | 'credit'

export const PAYMENT_TONE: Record<Payment, string> = {
  cash: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  credit: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
}

export const statusClass = (p: Payment) => 'inline-block rounded-md px-2 py-0.5 text-xs font-medium ' + PAYMENT_TONE[p]

/** What a sale's Bayar badge means (Penjualan, Kasir). */
export const SALE_LEGEND: LegendItem[] = [
  [<span className={statusClass('cash')}>Tunai</span>, 'Dibayar di kasir.'],
  [<span className={statusClass('credit')}>Kredit · belum dibayar</span>, 'Dicatat atas nama pembeli; muncul di Siapa Berutang.'],
  [<span className={statusClass('credit')}>Kredit · lunas</span>, 'Dilunasi tunai di Siapa Berutang.'],
  [<span className={statusClass('credit')}>Kredit · dipotong gaji</span>, 'Dipotong di slip sopir, settlement mitra, komisi mekanik atau gaji karyawan.'],
]

/** Confirm and cancel a sale; `toList` sends the browser back to Penjualan (from the sale's own page). */
export function VoidDialog({ sale, onClose, toList }: { sale: { id: number; number: string; payment: Payment } | null; onClose: () => void; toList?: boolean }) {
  return (
    <Dialog open={!!sale} onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Batalkan {sale?.number}?</DialogTitle>
          <DialogDescription>Stok barangnya kembali. Nota tidak bisa dikembalikan.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Tidak</Button>
          <Button variant="destructive" onClick={() => router.delete(route('kantin.sales.destroy', sale!.id), { data: toList ? { to_list: 1 } : {}, preserveScroll: true, onFinish: onClose })}>Ya, batalkan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The Barang & Stok page: its new page once it has moved, else the old one (the menu knows which). */
export function useItemsHref() {
  return usePage<SharedProps>().props.nav.flatMap(g => g.items).find(i => i.label === 'Barang & Stok')?.href
}

export type Overpriced = { id: number; code: string; label: string; buy: number; sell: number }

/**
 * What a buy price above the sell price most likely means, by rule: 1.5× or more is a pack/dus price typed
 * against a per-piece sell price (fix the buy price); less is a real loss per piece (raise the sell price).
 */
export const PACK_RATIO = 1.5
const diagnose = (i: Overpriced) => i.buy >= i.sell * PACK_RATIO
  ? { cause: 'Harga beli kemungkinan per pak/dus', fix: 'Atur satuan beli (isi per pak/dus) dan harga beli per pcs' }
  : { cause: 'Dijual di bawah modal', fix: `Naikkan harga jual di atas ${rp(i.buy)}` }

/**
 * Goods bought above their sell price, each with its likely cause and the fix, linked to the item in Barang & Stok.
 * One line until opened: a clean-up task, so it stays visible (the figures below are off) without pushing them down.
 */
export function PriceNotice({ items }: { items: Overpriced[] }) {
  const href = useItemsHref()
  const [open, setOpen] = useState(false)
  if (!items.length) return null
  return (
    <Card className="gap-0 border-amber-300 py-0 dark:border-amber-500/40">
      <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200', open && 'border-b')}>
        <AlertTriangle className="size-4 shrink-0" />
        <span><b>{items.length} barang harga beli lebih tinggi dari harga jual</b> · HPP dan laba kotor barang ini salah sampai harganya diperbaiki.</span>
        <Button variant="ghost" size="sm" className="ml-auto" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Tutup' : 'Lihat & perbaiki'} <ChevronDown className={cn('transition-transform', open && 'rotate-180')} />
        </Button>
      </div>
      {open && <Table>
        <TableHeader className="bg-muted/50"><TableRow>
          <TableHead className="pl-4">Barang</TableHead><TableHead className="text-right">Harga beli</TableHead><TableHead className="text-right">Harga jual</TableHead>
          <TableHead className="text-right">Rugi / pcs</TableHead><TableHead>Kemungkinan</TableHead><TableHead className="pr-4">Saran</TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {items.map(i => {
            const d = diagnose(i)
            return (
              <TableRow key={i.id}>
                <TableCell className="pl-4 font-medium">{i.label}</TableCell>
                <TableCell className="text-right tabular-nums">{rp(i.buy)}</TableCell>
                <TableCell className="text-right tabular-nums">{rp(i.sell)}</TableCell>
                <TableCell className="text-right text-destructive tabular-nums">{rp(i.buy - i.sell)}</TableCell>
                <TableCell className="text-muted-foreground">{d.cause}</TableCell>
                <TableCell className="pr-4">
                  {href ? <Link href={`${href}?q=${encodeURIComponent(i.code)}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">{d.fix} <ArrowRight className="size-3.5" /></Link> : d.fix}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>}
    </Card>
  )
}
