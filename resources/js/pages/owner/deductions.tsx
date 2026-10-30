import type { ReactNode } from 'react'
import { rp } from '@/lib/format'
import { Co, type Col, OwnerLayout, ReportTable, Stat } from './parts'

type Row = { id: number; contact_id: number; contact: string; company: string; date: string; amount: number; source: string; note: string | null; nets: string }

const SOURCES: Record<string, string> = { kantin_sale: 'Belanja kantin', work_order: 'Bengkel', fuel_claim: 'Kelebihan solar' }
const day = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })

const cols: Col<Row>[] = [
  { key: 'date', label: 'Tanggal', cell: r => day(r.date) },
  { key: 'company', label: 'Berutang ke', cell: r => <Co code={r.company} /> },
  { key: 'source', label: 'Asal', cell: r => SOURCES[r.source] ?? r.source },
  { key: 'note', label: 'Catatan', className: 'text-muted-foreground' },
  { key: 'amount', label: 'Jumlah', num: true, total: true, cell: r => rp(r.amount) },
]

export default function OwnerDeductions({ rows }: { rows: Row[] }) {
  const groups = Object.values(rows.reduce<Record<number, { key: string; label: ReactNode; text: string; rows: Row[]; amount: number }>>((g, r) => {
    g[r.contact_id] ??= { key: String(r.contact_id), label: <>{r.contact} <span className="ml-1 text-xs font-normal text-muted-foreground">→ {r.nets}</span></>, text: `${r.contact} ${r.nets}`, rows: [], amount: 0 }
    g[r.contact_id].rows.push(r)
    g[r.contact_id].amount += r.amount
    return g
  }, {})).sort((a, b) => b.amount - a.amount)
  const byNets = Object.entries(rows.reduce<Record<string, number>>((s, r) => ({ ...s, [r.nets]: (s[r.nets] ?? 0) + r.amount }), {})).sort((a, b) => b[1] - a[1])

  return (
    <OwnerLayout title="Potongan" active="Keuangan" withPeriod={false}
      description="Potong terbuka lintas perusahaan: orang atau mitra berutang ke salah satu perusahaan, dinetto otomatis di slip sopir, settlement mitra atau komisi mekanik berikutnya.">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Potong terbuka" value={rp(rows.reduce((s, r) => s + r.amount, 0))} note={`${groups.length} orang · ${rows.length} baris`} />
        {byNets.slice(0, 3).map(([nets, amount]) => <Stat key={nets} label={nets} value={rp(amount)} tone={nets.startsWith('Belum') ? 'warn' : undefined}
          note={`${groups.filter(g => g.rows[0].nets === nets).length} orang`} />)}
      </div>
      <ReportTable cols={cols} groups={groups} search="Cari nama, asal, HL/WS/KT…" empty="Tidak ada potong terbuka." />
    </OwnerLayout>
  )
}
