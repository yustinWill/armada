import { Link, router } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { Loader2, Lock, LockOpen, Pencil, Plus, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { DataTable, type Column } from '@/components/data-table'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import AppLayout from '@/layouts/app-layout'
import { num, rp, today } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Paginated } from '@/types'
import { useCan } from '@/lib/can'
import { type LegendItem } from '@/components/status-legend'

type Period = { id: number; code: string; name: string; startsOn: string; endsOn: string; starts: string; ends: string; days: number; locked: boolean }
type Next = { code: string; name: string; starts_on: string; ends_on: string }
type Props = { periods: Paginated<Period>; next: Next; lockedUntil: string | null; lockedLabel: string | null; filters: { q: string; sort: string | null; dir: string | null } }

const LEGEND: LegendItem[] = [
  [<span className="rounded-md px-2 py-0.5 text-xs font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">Terbuka</span>, 'Data di periode ini masih bisa ditambah dan diubah.'],
  [<span className="rounded-md px-2 py-0.5 text-xs font-medium bg-muted text-muted-foreground">Terkunci</span>, 'Sudah lewat tanggal penguncian: data di dalamnya tidak bisa ditambah, diubah atau dihapus.'],
]

export default function Periods({ periods, next, lockedUntil, lockedLabel, filters }: Props) {
  const can = useCan()
  const [editing, setEditing] = useState<Period | 'new' | null>(null)
  const [locking, setLocking] = useState(false)

  const columns: Column<Period>[] = [
    { key: 'name', label: 'Periode', render: p => <span className="font-medium">{p.name}</span> },
    { key: 'code', label: 'Kode', sortable: true, render: p => <span className="font-mono text-xs text-muted-foreground">{p.code}</span> },
    { key: 'starts_on', label: 'Mulai', sortable: true, render: p => p.starts },
    { key: 'ends', label: 'Sampai' },
    { key: 'days', label: 'Hari', align: 'right', render: p => num(p.days) },
    {
      key: 'locked', label: 'Status', legend: LEGEND,
      render: p => <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', p.locked ? 'bg-muted text-muted-foreground' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300')}>{p.locked ? 'Terkunci' : 'Terbuka'}</span>,
    },
  ]

  return (
    <AppLayout title="Periode" active="Pengaturan" description="Periode gaji dan settlement perusahaan ini (biasanya 1–15 dan 16–akhir bulan)."
      actions={can('masters') && <Button onClick={() => setEditing('new')}><Plus /> Tambah periode</Button>}>
      <Card className="gap-0 py-4">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-3">
            {lockedUntil ? <Lock className="size-5 shrink-0 text-muted-foreground" /> : <LockOpen className="size-5 shrink-0 text-muted-foreground" />}
            <div>
              <CardTitle>{lockedUntil ? `Dikunci sampai ${lockedLabel}` : 'Belum dikunci'}</CardTitle>
              <CardDescription>Data bertanggal sampai tanggal penguncian tidak bisa ditambah, diubah atau dihapus. Pembayaran hari ini atas data lama tetap bisa.</CardDescription>
            </div>
          </div>
          {can('lock') && <Button variant="outline" onClick={() => setLocking(true)}><Lock /> Ubah penguncian</Button>}
        </CardHeader>
      </Card>
      <DataTable rows={periods} columns={columns} filters={filters} searchPlaceholder="Cari periode…"
        actions={p => can('masters') && !p.locked && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(p)}><Pencil /></Button>} />
      {locking && <LockForm lockedUntil={lockedUntil} onClose={() => setLocking(false)} />}
      {editing && <PeriodForm period={editing === 'new' ? null : editing} next={next} onClose={() => setEditing(null)} />}
    </AppLayout>
  )
}

/** A new period starts as the next half-month (1–14, then 15–end; user, 2026-11-24). */
function PeriodForm({ period, next, onClose }: { period: Period | null; next: Next; onClose: () => void }) {
  const form = useForm(period ? { code: period.code, name: period.name, starts_on: period.startsOn, ends_on: period.endsOn } : next)
  const submit = () => {
    const done = { preserveScroll: true, onSuccess: onClose }
    period ? form.put(route('shared.periods.update', period.id), done) : form.post(route('shared.periods.store'), done)
  }

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{period ? `Ubah ${period.name}` : 'Tambah periode'}</DialogTitle>
          <DialogDescription>Slip sopir, settlement mitra, komisi mekanik dan potong dihitung per periode.</DialogDescription>
        </DialogHeader>
        <form id="period-form" onSubmit={e => (e.preventDefault(), submit())} className="grid gap-4 sm:grid-cols-2">
          <Field label="Kode" required error={form.errors.code}>
            <Input autoFocus value={form.data.code} placeholder="2026-11-P1" onChange={e => form.setData('code', e.target.value)} />
          </Field>
          <Field label="Nama" required error={form.errors.name}>
            <Input value={form.data.name} placeholder="Nov periode 1" onChange={e => form.setData('name', e.target.value)} />
          </Field>
          <Field label="Mulai" required error={form.errors.starts_on}>
            <Input type="date" value={form.data.starts_on} onChange={e => form.setData('starts_on', e.target.value)} />
          </Field>
          <Field label="Sampai" required error={form.errors.ends_on}>
            <Input type="date" value={form.data.ends_on} min={form.data.starts_on || undefined} onChange={e => form.setData('ends_on', e.target.value)} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="period-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type Preview = {
  leasing: { name: string; total: number; trucks: { truck: string; partner: string | null; amount: number; left: number | null }[] }[]
  missing: { period: string; label: string; names: string[]; route: string }[]
  made: { period: string; docs: string[] }[]
}
const NO_PREVIEW: Preview = { leasing: [], missing: [], made: [] }

/**
 * Tanggal penguncian: Akuntan and Pemilik only; moving it back reopens what was locked. The dialog checks the date first
 * (user, 2026-11-16, PeriodClose): what the periods it closes still lack (none can be made once locked), the leasing
 * locking charges (Leasing::close), and when moved back, the documents already made there, which an edit won't reach.
 */
function LockForm({ lockedUntil, onClose }: { lockedUntil: string | null; onClose: () => void }) {
  const form = useForm({ locked_until: lockedUntil ?? '' })
  const done = { preserveScroll: true, onSuccess: onClose }
  const [preview, setPreview] = useState<Preview | null>(NO_PREVIEW)
  const until = form.data.locked_until
  useEffect(() => {
    if (!until || until === lockedUntil) return setPreview(NO_PREVIEW)
    setPreview(null)
    const t = setTimeout(() => fetch(route('shared.periods.lock-preview', { locked_until: until }), { headers: { Accept: 'application/json' } })
      .then(r => r.json()).then(setPreview), 300)
    return () => clearTimeout(t)
  }, [until])

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Tanggal penguncian</DialogTitle>
          <DialogDescription>
            Biasanya hari terakhir periode yang sudah dilaporkan. Semua data bertanggal sampai hari itu terkunci, kecuali pembayaran yang dicatat sesudahnya.
            Leasing truk tiap periode yang ikut terkunci dicatat dan dikurangi dari sisa leasing, sekali saja.
          </DialogDescription>
        </DialogHeader>
        <form id="lock-form" onSubmit={e => (e.preventDefault(), form.put(route('shared.periods.lock'), done))}>
          <Field label="Kunci sampai" required error={form.errors.locked_until}>
            <Input type="date" autoFocus value={until} max={today()} onChange={e => form.setData('locked_until', e.target.value)} />
          </Field>
        </form>

        {preview === null && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Memeriksa periode…</p>}
        {!!preview?.missing.length && (
          <div role="alert" className="grid gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
            <p className="flex items-center gap-1.5 font-medium"><TriangleAlert className="size-4 shrink-0" /> Belum selesai di periode yang akan dikunci</p>
            <ul className="grid gap-1">
              {preview.missing.map(m => (
                <li key={m.period + m.label}>
                  <Link href={route(m.route)} className="font-medium underline">{m.label}</Link>, {m.period}: {m.names.slice(0, 4).join(', ')}{m.names.length > 4 && ` dan ${m.names.length - 4} lainnya`}
                </li>
              ))}
            </ul>
            <p>Setelah periodenya terkunci, dokumen ini tidak bisa dibuat dan Surat Tugas tidak bisa diselesaikan. Selesaikan dulu, lalu kunci.</p>
          </div>
        )}
        {!!preview?.made.length && (
          <div className="grid gap-1.5 rounded-lg border p-3">
            <p className="font-medium">Dokumen yang sudah dibuat tidak ikut berubah</p>
            <ul className="grid gap-0.5">{preview.made.map(m => <li key={m.period}>{m.period}: {m.docs.join(', ')}</li>)}</ul>
            <p className="text-muted-foreground">Kalau data di periode ini diubah, dokumen di atas tetap memakai angka lama. Periksa dan sesuaikan sendiri.</p>
          </div>
        )}
        {(preview?.leasing ?? []).map(p => (
          <div key={p.name} className="grid gap-1">
            <div className="flex justify-between font-medium"><span>Leasing {p.name}</span><span className="tabular-nums">{rp(p.total)}</span></div>
            <table className="w-full text-xs">
              <thead className="text-muted-foreground"><tr><th className="py-1 text-left font-normal">Truk</th><th className="text-right font-normal">Dicatat</th><th className="text-right font-normal">Sisa sesudahnya</th></tr></thead>
              <tbody>{p.trucks.map(t => (
                <tr key={t.truck} className="border-t">
                  <td className="py-1">{t.truck}{t.partner && <span className="text-muted-foreground"> · {t.partner}</span>}</td>
                  <td className="text-right tabular-nums">{rp(t.amount)}</td>
                  <td className="text-right tabular-nums">{t.left === null ? <span className="text-muted-foreground">tidak dicatat</span> : t.left === 0 ? 'lunas' : rp(t.left)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ))}

        <DialogFooter>
          {lockedUntil && <Button variant="outline" className="sm:mr-auto" disabled={form.processing} onClick={() => router.put(route('shared.periods.lock'), { locked_until: null }, done)}><LockOpen /> Buka semua</Button>}
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="lock-form" disabled={form.processing || !until || preview === null}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
