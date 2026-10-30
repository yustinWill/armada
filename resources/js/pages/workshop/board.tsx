import { Link, router, useForm } from '@inertiajs/react'
import { Loader2, Plus, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/data-table'
import { Field } from '@/components/field'
import { Pick } from '@/components/pick'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Option, Paginated } from '@/types'
import { PickMany } from './pick-many'
import { useCan } from '@/lib/can'

type Job = { id: number; number: string; vehicle: string; complaint: string | null; inAt: string; mechanics: number[] }
type LogRow = { id: number; date: string; mechanic: string; workOrderId: number; number: string; vehicle: string; service: string; with: string; fee: number; mine: number }
type Props = {
  stats: { mechanics: number; idle: string[]; open: number; occupancy: number; period: string | null }
  waiting: Job[]
  board: { id: number; label: string; name: string; occupancy: number; job: (Job & { with: string[] }) | null }[]
  open: Option[]
  mechanics: Option[]
  log: Paginated<LogRow>
  filters: { period: string | number | null; mechanic: number | null; q: string; sort: string | null; dir: string | null }
  periods: Option[]
  mechanicShare: number
}

const pct = (v: number) => num(v * 100) + '%'

function Stat({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription className="text-xs font-medium tracking-wide uppercase">{label}</CardDescription>
        <div className="text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </CardHeader>
    </Card>
  )
}

export default function Board({ stats, waiting, board, open, mechanics, log, filters, periods, mechanicShare }: Props) {
  const can = useCan()
  const [assigning, setAssigning] = useState<number | null | 'any'>(null)
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })
  const show = (id: number) => route('workshop.work-orders.show', id)

  const columns: Column<LogRow>[] = [
    { key: 'wo_date', label: 'Tanggal', sortable: true, render: r => r.date },
    { key: 'mechanic', label: 'Mekanik', render: r => <span className="font-medium">{r.mechanic}</span> },
    { key: 'number', label: 'WO', render: r => <Link href={show(r.workOrderId)} className="font-mono text-xs text-primary hover:underline">{r.number}</Link> },
    { key: 'vehicle', label: 'Kendaraan' },
    { key: 'service', label: 'Jasa' },
    { key: 'with', label: 'Bersama', className: 'text-muted-foreground', render: r => r.with || '–' },
    { key: 'fee', label: 'Fee jasa', align: 'right', render: r => rp(r.fee) },
    { key: 'mine', label: 'Bagian', align: 'right', render: r => <span className="font-medium">{rp(r.mine)}</span> },
  ]

  return (
    <AppLayout title="Papan Mekanik" active="Harian" description="Siapa mengerjakan kendaraan apa, antrean, dan log kerja per mekanik."
      actions={<>
        {can('entry') && <Button variant="outline" onClick={() => setAssigning('any')} disabled={!open.length}><UserPlus /> Tugaskan mekanik</Button>}
        {can('entry') && <Button render={<Link href={route('workshop.work-orders.create')} />}><Plus /> Kendaraan masuk</Button>}
      </>}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Mekanik sibuk" value={`${stats.mechanics - stats.idle.length} / ${stats.mechanics}`} note={stats.idle.length ? `Idle: ${stats.idle.join(', ')}` : 'Semua sedang bekerja'} />
        <Stat label="Kendaraan menunggu" value={num(waiting.length)} note={waiting.length ? `Paling lama sejak ${waiting[0].inAt}` : 'Tidak ada antrean'} />
        <Stat label="Di bengkel" value={num(stats.open)} note="work order belum keluar" />
        <Stat label="Okupansi rata-rata" value={pct(stats.occupancy)} note={stats.period} />
      </div>

      {waiting.length > 0 && (
        <Card className="border-amber-300 dark:border-amber-500/40">
          <CardHeader><CardTitle>Kendaraan menunggu mekanik</CardTitle></CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {waiting.map(w => (
              <div key={w.id} className="flex items-start justify-between gap-2 rounded-lg border p-3">
                <Link href={show(w.id)} className="min-w-0">
                  <div className="font-semibold">{w.vehicle} <span className="font-normal text-muted-foreground">· {w.complaint ?? '–'}</span></div>
                  <div className="text-xs text-muted-foreground">{w.number} · masuk {w.inAt}</div>
                </Link>
                {can('entry') && <Button size="sm" variant="outline" onClick={() => setAssigning(w.id)}>Tugaskan</Button>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {board.map(m => (
          <Card key={m.id} size="sm">
            <CardHeader>
              <CardTitle>{m.label}</CardTitle>
              <CardAction>
                <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', m.job ? 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300' : 'bg-muted text-muted-foreground')}>{m.job ? 'Sibuk' : 'Idle'}</span>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {m.job ? (
                <Link href={show(m.job.id)}>
                  <div className="font-medium">{m.job.vehicle} · {m.job.complaint ?? '–'}</div>
                  <div className="text-xs text-muted-foreground">{m.job.number} · sejak {m.job.inAt}{m.job.with.length > 0 && ` · bersama ${m.job.with.join(', ')}`}</div>
                </Link>
              ) : <div className="text-muted-foreground">Tidak sedang mengerjakan kendaraan.</div>}
              <div className="text-xs text-muted-foreground">Okupansi periode: <b className="text-foreground">{pct(m.occupancy)}</b></div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-2">
        <div>
          <h2 className="font-semibold">Log kerja</h2>
          <p className="text-sm text-muted-foreground">Jasa per mekanik dari work order yang sudah keluar. Bagian = fee × {num(mechanicShare * 100)}% ÷ jumlah mekanik.</p>
        </div>
        <DataTable
          rows={log}
          columns={columns}
          filters={filters as Record<string, string | null>}
          searchPlaceholder="Cari mekanik, WO, kendaraan, jasa…"
          toolbar={<>
            <Select items={[{ value: '', label: 'Semua periode' }, ...periods]} value={String(filters.period ?? '')} onValueChange={v => reload({ period: String(v) })}>
              <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">Semua periode</SelectItem>
                {periods.map(p => <SelectItem key={p.value} value={String(p.value)}>{p.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="w-56"><Pick options={mechanics} value={filters.mechanic} onChange={v => reload({ mechanic: v ? String(v) : undefined })} placeholder="Semua mekanik" /></div>
          </>}
          empty="Belum ada jasa di periode ini."
        />
      </div>

      {assigning !== null && <AssignForm workOrderId={assigning === 'any' ? null : assigning} open={open} mechanics={mechanics} onClose={() => setAssigning(null)} />}
    </AppLayout>
  )
}

function AssignForm({ workOrderId, open, mechanics, onClose }: { workOrderId: number | null; open: Option[]; mechanics: Option[]; onClose: () => void }) {
  const form = useForm({ work_order_id: workOrderId, mechanics: [] as Option['value'][] })

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tugaskan mekanik</DialogTitle>
          <DialogDescription>Mekanik ditambahkan ke work order; yang sudah ada tetap.</DialogDescription>
        </DialogHeader>
        <form id="assign-form" onSubmit={e => (e.preventDefault(), form.post(route('workshop.board.assign'), { preserveScroll: true, onSuccess: onClose }))} className="grid gap-4">
          <Field label="Kendaraan di bengkel" required error={form.errors.work_order_id}>
            <Pick options={open} value={form.data.work_order_id} onChange={v => form.setData('work_order_id', v as number | null)} invalid={!!form.errors.work_order_id} />
          </Field>
          <Field label="Mekanik" required error={form.errors.mechanics}>
            <PickMany options={mechanics} value={form.data.mechanics} onChange={v => form.setData('mechanics', v)} invalid={!!form.errors.mechanics} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="assign-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Tugaskan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
