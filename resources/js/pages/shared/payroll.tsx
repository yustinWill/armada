import { router } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { type PeriodChoice, PeriodFilter, type ScopeValue } from '@/components/period-picker'
import { CheckCheck, Loader2, Pencil, UserMinus, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Confirm } from '@/components/confirm'
import { Field } from '@/components/field'
import { KantinDebts } from '@/components/kantin-debts'
import { Pick } from '@/components/pick'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Option } from '@/types'
import { MarkPaid } from '@/components/mark-paid'
import { StatusPill } from '@/components/status-pill'
import { LegendHead, type LegendItem } from '@/components/status-legend'

type Row = {
  id: number; employee: string; position: string | null; employeeId: number | null
  base: number; overtime: number; bonus: number; deductions: number; kantin: number
  net: number | null; posted: boolean; paid: boolean; slipId: number | null; number: string | null
}
type Props = { period: { id: string; name: string; paysSalary: boolean } | null; rows: Row[]; scope: ScopeValue; choices: PeriodChoice[]; candidates: Option[] }
type Extras = Record<number, { overtime: string; bonus: string }>

const STATUS = {
  paid: ['Dibayar', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'],
  posted: ['Hutang', 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'],
  open: ['Belum diposting', 'bg-muted text-muted-foreground'],
} as const

const LEGEND: LegendItem[] = [
  [<StatusPill style={STATUS.open} />, 'Belum masuk slip gaji periode ini; gaji pokok masih bisa diubah.'],
  [<StatusPill style={STATUS.posted} />, 'Slip gaji sudah diposting, belum dibayar ke karyawan.'],
  [<StatusPill style={STATUS.paid} />, 'Ditandai dibayar. Salah tekan? Batal dibayar.'],
]

/** Gaji Karyawan (App\Services\Payroll): base + lembur + bonus − potongan per period, as the sheet; posting freezes the slips. */
export default function Payroll({ period, rows, scope, choices, candidates }: Props) {
  const can = useCan()
  const [extras, setExtras] = useState<Extras>({})
  const [posting, setPosting] = useState(false)
  const [kantin, setKantin] = useState<number[]>([])
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const [removing, setRemoving] = useState<Row | null>(null)
  const open = rows.filter(r => !r.posted)
  const extra = (r: Row, k: 'overtime' | 'bonus') => (r.posted ? r[k] : Number(extras[r.id]?.[k] || 0))
  const net = (r: Row) => r.net ?? r.base + extra(r, 'overtime') + extra(r, 'bonus') - r.deductions
  const total = (f: (r: Row) => number) => rows.reduce((s, r) => s + f(r), 0)
  const setExtra = (id: number, k: 'overtime' | 'bonus', v: string) => setExtras(e => ({ ...e, [id]: { ...(e[id] ?? { overtime: '', bonus: '' }), [k]: v } }))
  const done = { preserveScroll: true, onSuccess: () => (setPosting(false), setRemoving(null)) }
  const money = (r: Row, k: 'overtime' | 'bonus') => r.posted || !can('period')
    ? (r[k] ? rp(r[k]) : '–')
    : <Input type="number" min={0} step="any" aria-label={`${k === 'overtime' ? 'Lembur' : 'Bonus'} ${r.employee}`} className="ml-auto h-8 w-28 text-right"
        value={extras[r.id]?.[k] ?? ''} placeholder="0" onChange={e => setExtra(r.id, k, e.target.value)} />

  return (
    <AppLayout title="Gaji Karyawan" active="Periode"
      description="Gaji pokok + lembur + bonus − potongan, sebulan sekali di periode 15–akhir. Lembur dan bonus diisi sebelum posting; potongan terbuka (bengkel, solar, dll.) ikut dinetkan, utang kantin hanya yang dicentang."
      actions={can('period') && <>
        <Button variant="outline" onClick={() => setEditing('new')}><UserPlus /> Tambah karyawan</Button>
        <Button disabled={!period || !open.length} onClick={() => (setKantin([]), setPosting(true))}><CheckCheck /> Posting gaji periode</Button>
      </>}>
      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-wrap items-center gap-3 border-b p-3">
          <PeriodFilter scope={scope} periods={choices} filters={{}} modes={['period']} />
          <span className="text-sm text-muted-foreground">{open.length ? `${open.length} karyawan belum diposting` : rows.length ? 'Semua gaji periode ini sudah diposting' : ''}</span>
        </div>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Karyawan</TableHead><TableHead className="text-right">Gaji pokok</TableHead><TableHead className="text-right">Lembur</TableHead>
            <TableHead className="text-right">Bonus</TableHead><TableHead className="text-right">Potongan</TableHead><TableHead className="text-right">Utang kantin</TableHead>
            <TableHead className="text-right">Bersih</TableHead><TableHead><LegendHead items={LEGEND} /></TableHead><TableHead className="pr-4" />
          </TableRow></TableHeader>
          <TableBody>
            {rows.length === 0 && <TableRow><TableCell colSpan={9} className="py-10 text-center text-muted-foreground">{period && !period.paysSalary ? 'Gaji dibayar sebulan sekali, di periode yang berakhir di akhir bulan (15–akhir). Pilih periode itu.' : 'Belum ada karyawan di daftar gaji. Tambahkan dengan "Tambah karyawan".'}</TableCell></TableRow>}
            {rows.map(r => {
              const [label, tone] = STATUS[r.paid ? 'paid' : r.posted ? 'posted' : 'open']
              return (
                <TableRow key={r.id}>
                  <TableCell className="pl-4"><div className="font-medium">{r.employee}</div>{(r.position || r.number) && <div className="text-xs text-muted-foreground">{[r.position, r.number].filter(Boolean).join(' · ')}</div>}</TableCell>
                  <TableCell className="text-right tabular-nums">{rp(r.base)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(r, 'overtime')}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(r, 'bonus')}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.deductions ? rp(-r.deductions) : '–'}</TableCell>
                  <TableCell className="text-right text-muted-foreground tabular-nums" title="Dipotong hanya jika dicentang saat posting">{r.kantin ? rp(r.kantin) : '–'}</TableCell>
                  <TableCell className={cn('text-right font-semibold tabular-nums', net(r) < 0 && 'text-destructive')}>{rp(net(r))}</TableCell>
                  <TableCell><span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', tone)}>{label}</span></TableCell>
                  <TableCell className="pr-4 text-right whitespace-nowrap">
                    {can('period') && r.slipId && <MarkPaid paid={r.paid} pay={route('shared.payroll.pay', r.slipId)} unpay={route('shared.payroll.unpay', r.slipId)} what={`gaji ${r.employee}`} net={r.net ?? 0} />}
                    {can('period') && !r.posted && r.employeeId && <>
                      <Button size="icon-sm" variant="ghost" aria-label="Ubah gaji pokok" onClick={() => setEditing(r)}><Pencil /></Button>
                      <Button size="icon-sm" variant="ghost" aria-label="Keluarkan dari daftar gaji" className="text-destructive" onClick={() => setRemoving(r)}><UserMinus /></Button>
                    </>}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
          {rows.length > 0 && (
            <TableFooter><TableRow>
              <TableCell className="pl-4">Total</TableCell><TableCell className="text-right tabular-nums">{rp(total(r => r.base))}</TableCell>
              <TableCell className="text-right tabular-nums">{rp(total(r => extra(r, 'overtime')))}</TableCell><TableCell className="text-right tabular-nums">{rp(total(r => extra(r, 'bonus')))}</TableCell>
              <TableCell className="text-right tabular-nums">{rp(-total(r => r.deductions))}</TableCell><TableCell />
              <TableCell className="text-right tabular-nums">{rp(total(net))}</TableCell><TableCell colSpan={2} />
            </TableRow></TableFooter>
          )}
        </Table>
      </Card>

      <Dialog open={posting} onOpenChange={setPosting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Posting gaji {period?.name}?</DialogTitle>
            <DialogDescription>{open.length} slip dibuat dengan lembur dan bonus yang diisi, dan potongan terbuka mereka ditutup. Setelah diposting, angka tidak bisa diubah.</DialogDescription>
          </DialogHeader>
          <KantinDebts people={open.filter(r => r.kantin > 0).map(r => ({ id: r.id, label: r.employee, amount: r.kantin }))} value={kantin} onChange={setKantin} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setPosting(false)}>Batal</Button>
            <Button onClick={() => router.post(route('shared.payroll.post'), { period: period!.id, lines: extras, kantin }, done)}>Ya, posting</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Confirm open={!!removing} destructive title={`Keluarkan ${removing?.employee} dari daftar gaji?`}
        description="Tidak ikut posting gaji berikutnya. Slip yang sudah diposting tetap ada." confirmLabel="Ya, keluarkan"
        onCancel={() => setRemoving(null)} onConfirm={() => router.delete(route('shared.payroll.destroy', removing!.employeeId!), done)} />
      {editing && <EmployeeForm row={editing === 'new' ? null : editing} candidates={candidates} onClose={() => setEditing(null)} />}
    </AppLayout>
  )
}

function EmployeeForm({ row, candidates, onClose }: { row: Row | null; candidates: Option[]; onClose: () => void }) {
  const form = useForm({ contact_id: null as Option['value'] | null, base_pay: row?.base ?? ('' as number | string), position: row?.position ?? '' })
  const done = { preserveScroll: true, onSuccess: onClose }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{row ? `Gaji pokok ${row.employee}` : 'Tambah karyawan ke daftar gaji'}</DialogTitle>
          <DialogDescription>{row ? 'Berlaku untuk posting berikutnya; slip yang sudah diposting tidak berubah.' : 'Pilih kontak berperan Karyawan (tambahkan di Kontak bila belum ada).'}</DialogDescription>
        </DialogHeader>
        <form id="employee-form" className="grid gap-4 sm:grid-cols-2"
          onSubmit={e => (e.preventDefault(), row ? form.put(route('shared.payroll.update', row.employeeId!), done) : form.post(route('shared.payroll.store'), done))}>
          {!row && (
            <Field label="Karyawan" required error={form.errors.contact_id} className="sm:col-span-2">
              <Pick options={candidates} value={form.data.contact_id} onChange={v => form.setData('contact_id', v)} placeholder="Cari karyawan…" invalid={!!form.errors.contact_id} />
            </Field>
          )}
          <Field label="Gaji pokok (Rp)" required error={form.errors.base_pay} hint="per bulan, diposting di periode 15–akhir">
            <Input type="number" min={0} step="any" value={form.data.base_pay} onChange={e => form.setData('base_pay', e.target.value)} />
          </Field>
          <Field label="Jabatan" error={form.errors.position}>
            <Input value={form.data.position} placeholder="mis. Admin, Juru masak" onChange={e => form.setData('position', e.target.value)} />
          </Field>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="employee-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
