import { router } from '@inertiajs/react'
import { DataTable, type Column } from '@/components/data-table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { stamp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Paginated } from '@/types'
import { Co, OwnerLayout } from './parts'

type Log = { id: number; at: string; user: string; company: string | null; action: 'created' | 'updated' | 'deleted'; type: string; label: string; changes: Record<string, unknown> }
type Props = { logs: Paginated<Log>; actions: Record<string, string>; filters: Record<string, string | undefined> }

const TONE = { created: 'text-emerald-700 dark:text-emerald-400', updated: 'text-amber-700 dark:text-amber-400', deleted: 'text-destructive' }
const show = (v: unknown) => (v === null || v === undefined || v === '' ? '–' : typeof v === 'object' ? JSON.stringify(v) : String(v))
const SHOWN = 6

/** What changed: before → after per field; for an added or deleted row, its fields (ids last). */
function Changes({ log }: { log: Log }) {
  const entries = Object.entries(log.changes).sort(([a], [b]) => Number(a === 'id' || a.endsWith('_id')) - Number(b === 'id' || b.endsWith('_id')))
  return (
    <div className="grid gap-0.5 text-xs">
      {entries.slice(0, SHOWN).map(([k, v]) => (
        <div key={k} className="break-words"><span className="text-muted-foreground">{k}:</span>{' '}
          {log.action === 'updated' && Array.isArray(v) ? <><span className="line-through opacity-60">{show(v[0])}</span> → {show(v[1])}</> : show(v)}
        </div>
      ))}
      {entries.length > SHOWN && <details><summary className="cursor-pointer text-muted-foreground">+{entries.length - SHOWN} lagi</summary>
        {entries.slice(SHOWN).map(([k, v]) => <div key={k} className="break-words"><span className="text-muted-foreground">{k}:</span> {Array.isArray(v) && log.action === 'updated' ? `${show(v[0])} → ${show(v[1])}` : show(v)}</div>)}
      </details>}
    </div>
  )
}

export default function OwnerHistory({ logs, actions, filters }: Props) {
  const reload = (params: Record<string, string | undefined>) => router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })
  const pick = (key: string, items: [string, string][], all: string) => (
    <Select items={[{ value: '', label: all }, ...items.map(([value, label]) => ({ value, label }))]} value={filters[key] ?? ''} onValueChange={v => reload({ [key]: v ? String(v) : undefined })}>
      <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
      <SelectContent>{[['', all], ...items].map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
    </Select>
  )
  const columns: Column<Log>[] = [
    { key: 'created_at', label: 'Waktu', sortable: true, render: l => <span className="whitespace-nowrap">{stamp(l.at)}</span> },
    { key: 'user', label: 'Oleh' },
    { key: 'company', label: '', render: l => l.company ? <Co code={l.company} /> : null },
    { key: 'action', label: 'Aksi', render: l => <span className={cn('font-medium', TONE[l.action])}>{actions[l.action]}</span> },
    { key: 'label', label: 'Data', render: l => <><div className="font-medium">{l.label}</div><div className="text-xs text-muted-foreground">{l.type}</div></> },
    { key: 'changes', label: 'Perubahan', className: 'max-w-md', render: l => <Changes log={l} /> },
  ]

  return (
    <OwnerLayout title="Riwayat Perubahan" active="Kontrol" withPeriod={false}
      description="Siapa menambah, mengubah atau menghapus apa, di semua perusahaan. Hanya bisa dibaca.">
      <DataTable rows={logs} columns={columns} filters={filters} searchPlaceholder="Cari nomor, nama, pengguna…"
        toolbar={<>{pick('aksi', Object.entries(actions), 'Semua aksi')}{pick('co', [['HL', 'Hauling'], ['WS', 'Bengkel'], ['KT', 'Kantin']], 'Semua perusahaan')}</>}
        empty="Belum ada perubahan tercatat." />
    </OwnerLayout>
  )
}
