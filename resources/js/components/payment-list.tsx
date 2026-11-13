import { router } from '@inertiajs/react'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Confirm } from '@/components/confirm'
import { Button } from '@/components/ui/button'
import { rp } from '@/lib/format'

export type Payment = { id: number; date: string; amount: number; note: string | null }

/** The instalments of one bill; with `destroy` (its delete URL) each one can be removed after a confirm, then `onDone`. */
export function PaymentList({ items, what, destroy, onDone }: { items: Payment[]; what: string; destroy?: (id: number) => string; onDone?: () => void }) {
  const [removing, setRemoving] = useState<Payment | null>(null)
  if (!items.length) return null

  return (
    <>
      <div className="rounded-lg border text-sm">
        {items.map(p => (
          <div key={p.id} className="flex items-center justify-between gap-3 border-b px-3 py-1.5 last:border-0">
            <span>{p.date} <span className="text-muted-foreground">{p.note}</span></span>
            <span className="flex items-center gap-1 tabular-nums">
              {rp(p.amount)}
              {destroy && <Button size="icon-sm" variant="ghost" className="text-destructive" aria-label={`Hapus pembayaran ${p.date}`} onClick={() => setRemoving(p)}><Trash2 /></Button>}
            </span>
          </div>
        ))}
      </div>
      <Confirm
        open={!!removing}
        destructive
        title={`Hapus pembayaran ${rp(removing?.amount)}?`}
        description={`Pembayaran ${what} tanggal ${removing?.date} dihapus, jadi jumlah itu terutang lagi. Tercatat di Riwayat Perubahan.`}
        confirmLabel="Hapus pembayaran"
        onCancel={() => setRemoving(null)}
        onConfirm={() => router.delete(destroy!(removing!.id), { preserveScroll: true, onSuccess: onDone, onFinish: () => setRemoving(null) })}
      />
    </>
  )
}
