// What the Kantin pages share. Not a page: nothing renders 'kantin/parts'.
import { router, usePage } from '@inertiajs/react'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { rp } from '@/lib/format'
import type { SharedProps } from '@/types'

/** A sale as SaleController::row sends it. */
export type SaleRow = {
  id: number; number: string; date: string; dateLabel: string; buyer: string | null; items: string
  payment: Payment; status: string; total: number; hpp: number
}

export type Payment = 'cash' | 'credit' | 'potong'

export const PAYMENT_TONE: Record<Payment, string> = {
  cash: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  credit: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  potong: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
}

export const statusClass = (p: Payment) => 'inline-block rounded-md px-2 py-0.5 text-xs font-medium ' + PAYMENT_TONE[p]

/** Confirm and cancel a sale; `toList` sends the browser back to Penjualan (from the sale's own page). */
export function VoidDialog({ sale, onClose, toList }: { sale: { id: number; number: string; payment: Payment } | null; onClose: () => void; toList?: boolean }) {
  return (
    <Dialog open={!!sale} onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Batalkan {sale?.number}?</DialogTitle>
          <DialogDescription>Stok barangnya kembali{sale?.payment === 'potong' && ', dan potong gajinya dihapus'}. Nota tidak bisa dikembalikan.</DialogDescription>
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

/** Goods bought above their sell price: a pack price typed against a piece price makes their HPP wrong. */
export function PriceNotice({ items }: { items: { id: number; label: string; buy: number; sell: number }[] }) {
  const href = useItemsHref()
  if (!items.length) return null
  return (
    <div className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <div>
        <b>{items.length} barang harga beli lebih tinggi dari harga jual.</b>{' '}
        Di sheet, harga beli kadang ditulis per pak/dus sedangkan harga jual per pcs, jadi HPP dan laba kotor barang ini salah.
        Perbaiki harga beli per pcs (atau harga jual) di <a href={href} className="underline">Barang & Stok</a>:{' '}
        {items.map((i, n) => <span key={i.id}>{i.label} (beli {rp(i.buy)}, jual {rp(i.sell)}){n < items.length - 1 ? ', ' : '.'}</span>)}
      </div>
    </div>
  )
}
