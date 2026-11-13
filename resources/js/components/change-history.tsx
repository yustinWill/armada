import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { stamp } from '@/lib/format'

/** One row of ChangeLog::history: who, when, what was done, and "Label: before → after" per field. */
export type HistoryRow = { id: number; at: string; by: string | null; action: string; label: string | null; changes: string[] }

/** Riwayat perubahan of a record, on its own page (user, 2026-11-13: settings, routes, customers keep their audit log). */
export function ChangeHistory({ rows, what = 'data ini', className }: { rows: HistoryRow[]; what?: string; className?: string }) {
  return (
    <Card className={['gap-0 py-0', className].filter(Boolean).join(' ')}>
      <CardHeader className="border-b py-4"><CardTitle>Riwayat perubahan</CardTitle><CardDescription>Siapa mengubah {what}, kapan, dari berapa ke berapa.</CardDescription></CardHeader>
      {rows.length === 0 ? <p className="px-4 py-6 text-center text-sm text-muted-foreground">Belum pernah diubah.</p> : (
        <ul className="divide-y text-sm">
          {rows.map(h => (
            <li key={h.id} className="grid gap-1 px-4 py-3 sm:grid-cols-[11rem_1fr] sm:gap-4">
              <div className="text-muted-foreground"><div>{stamp(h.at)}</div><div className="text-xs">{h.by ?? '–'}</div></div>
              {h.changes.length ? <ul className="grid gap-0.5">{h.changes.map(c => <li key={c}>{c}</li>)}</ul> : <div>{h.action === 'Tambah' ? 'Dibuat' : h.action === 'Hapus' ? 'Dihapus' : h.action}</div>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
