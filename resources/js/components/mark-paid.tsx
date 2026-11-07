import { router } from '@inertiajs/react'
import { Check, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Confirm } from '@/components/confirm'
import { Button } from '@/components/ui/button'
import { rp } from '@/lib/format'

/**
 * "Tandai dibayar" of a period payout (slip, settlement, gaji, komisi), and its undo, each behind a confirm.
 * Marking paid only records the day; nothing else reads it, so a mistaken press can be taken back.
 */
export function MarkPaid({ paid, pay, unpay, what, net, size = 'sm' }: {
  paid: boolean; pay: string; unpay: string; what: string; net: number; size?: 'sm' | 'default'
}) {
  const [open, setOpen] = useState(false)
  return <>
    {paid
      ? <Button size={size} variant="ghost" className="text-muted-foreground" onClick={() => setOpen(true)}><Undo2 /> Batal dibayar</Button>
      : <Button size={size} variant={size === 'sm' ? 'outline' : 'default'} onClick={() => setOpen(true)}><Check /> Tandai dibayar</Button>}
    <Confirm open={open} destructive={paid}
      title={paid ? `Batalkan tanda dibayar ${what}?` : `${what[0].toUpperCase()}${what.slice(1)} sudah dibayar?`}
      description={paid
        ? 'Kembali ke belum dibayar. Hanya tandanya yang dibatalkan; uang yang sudah diberikan tidak tercatat di tempat lain.'
        : `Bersih ${rp(net)} ditandai dibayar hari ini. Bila salah tekan, bisa dibatalkan dengan "Batal dibayar".`}
      confirmLabel={paid ? 'Ya, batalkan' : 'Ya, dibayar'}
      onCancel={() => setOpen(false)}
      onConfirm={() => router.post(paid ? unpay : pay, {}, { preserveScroll: true, onSuccess: () => setOpen(false) })} />
  </>
}
