import { router, usePage } from '@inertiajs/react'
import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { SharedProps } from '@/types'

/** "Data diambil 3 Nov 2026 10:25 WIB · Muat ulang" under a Dasbor: how fresh its figures are, refreshed in place. */
export function FetchedAt() {
  const { fetchedAt } = usePage<SharedProps>().props
  const [loading, setLoading] = useState(false)
  return (
    <footer className="flex flex-wrap items-center justify-end gap-2 border-t pt-3 text-xs text-muted-foreground">
      Data diambil {fetchedAt}
      <Button variant="ghost" size="sm" disabled={loading} onClick={() => router.reload({ onStart: () => setLoading(true), onFinish: () => setLoading(false) })}>
        <RefreshCw className={loading ? 'animate-spin' : undefined} /> Muat ulang
      </Button>
    </footer>
  )
}
