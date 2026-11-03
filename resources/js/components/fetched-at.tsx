import { router, usePage } from '@inertiajs/react'
import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { stamp, zoneName } from '@/lib/format'
import type { SharedProps } from '@/types'

/**
 * "Data diambil 3 Nov 2026 10:25 WITA · Muat ulang" under a Dasbor: how fresh its figures are, refreshed in place,
 * and which zones the page uses (times in the viewer's own zone, business days in the company's).
 */
export function FetchedAt() {
  const { fetchedAt, businessZone } = usePage<SharedProps>().props
  const [loading, setLoading] = useState(false)
  return (
    <footer className="flex flex-wrap items-center justify-end gap-x-2 border-t pt-3 text-xs text-muted-foreground">
      <span>Data diambil {stamp(fetchedAt)}</span>
      <span>· jam ditampilkan dalam {zoneName()} (zona perangkat ini), hari dan periode dihitung dalam {businessZone}</span>
      <Button variant="ghost" size="sm" disabled={loading} onClick={() => router.reload({ onStart: () => setLoading(true), onFinish: () => setLoading(false) })}>
        <RefreshCw className={loading ? 'animate-spin' : undefined} /> Muat ulang
      </Button>
    </footer>
  )
}
