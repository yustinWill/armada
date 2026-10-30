import { Link, router } from '@inertiajs/react'
import { Banknote, FileText, Loader2, Scissors } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Confirm } from '@/components/confirm'
import { DataTable, type Column } from '@/components/data-table'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableFooter, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import AppLayout from '@/layouts/app-layout'
import { rp } from '@/lib/format'
import type { Paginated } from '@/types'
import { statusClass, type SaleRow } from '../parts'
import { useCan } from '@/lib/can'

type Row = { id: number; label: string; kind: string; credit: number; potong: number; owed: number }
type Notes = { contact: number; sales: SaleRow[]; other: { id: number; dateLabel: string; note: string; amount: number }[] }
type Props = {
  rows: Paginated<Row>
  totals: { people: number; owed: number; credit: number; potong: number }
  filters: { tab: string; q?: string; sort?: string; dir?: string }
  notes?: Notes
}

const dash = (n: number) => (n > 0 ? rp(n) : '–')

export default function Debts({ rows, totals: t, filters, notes }: Props) {
  const can = useCan()
  const [open, setOpen] = useState<Row | null>(null)
  const [paying, setPaying] = useState<Row | null>(null)
  const [busy, setBusy] = useState(false)
  // credit notes a Kepala ticks to move to potong gaji (user, 2026-10-30: a Kasir can't)
  const [picked, setPicked] = useState<number[]>([])
  const [confirming, setConfirming] = useState(false)
  const approver = can('approve')
  const pickedTotal = (notes?.sales ?? []).filter(s => picked.includes(s.id)).reduce((t, s) => t + s.total, 0)
  const toggle = (id: number, on: boolean) => setPicked(p => (on ? [...p, id] : p.filter(x => x !== id)))
  const toPotong = () => router.post(route('kantin.debts.potong', open!.id), { sales: picked }, {
    preserveScroll: true, onSuccess: () => (setOpen(null), setConfirming(false)), onError: e => (toast.error(Object.values(e)[0]), setConfirming(false)),
  })
  const reload = (params: Record<string, string | undefined>) =>
    router.get(location.pathname, { ...filters, page: undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true })
  const showNotes = (r: Row) => {
    setOpen(r)
    setPicked([])
    router.reload({ only: ['notes'], data: { contact: r.id } })
  }

  const columns: Column<Row>[] = [
    { key: 'name', label: 'Nama', sortable: true, render: r => <button type="button" className="text-left font-medium hover:underline" onClick={() => showNotes(r)}>{r.label}</button> },
    { key: 'kind', label: 'Jenis', render: r => <span className="text-muted-foreground">{r.kind}</span> },
    { key: 'credit', label: 'Kredit', align: 'right', sortable: true, render: r => <span className="text-amber-700 dark:text-amber-400">{dash(r.credit)}</span> },
    { key: 'potong', label: 'Potong gaji', align: 'right', sortable: true, render: r => <span className="text-sky-700 dark:text-sky-400">{dash(r.potong)}</span> },
    { key: 'owed', label: 'Total', align: 'right', sortable: true, render: r => <b>{rp(r.owed)}</b> },
    { key: 'slip', label: 'Dipotong di', render: r => <span className="text-muted-foreground">{r.potong > 0 ? (r.kind === 'Sopir' ? 'Slip sopir berikutnya' : 'Slip gaji berikutnya') : '–'}</span> },
  ]

  return (
    <AppLayout
      title="Siapa Berutang"
      active="Laporan"
      description={<>Total <b className="text-foreground">{rp(t.owed)}</b> dari {t.people} orang: kredit {rp(t.credit)} menunggu dibayar tunai, potong gaji {rp(t.potong)} dipotong di slip berikutnya orang itu.</>}
    >
      <DataTable
        rows={rows}
        columns={columns}
        filters={filters}
        searchPlaceholder="Cari kode, nama…"
        empty="Tidak ada yang berutang."
        toolbar={
          <Tabs value={filters.tab} onValueChange={v => reload({ tab: String(v) })}>
            <TabsList>
              <TabsTrigger value="all">Semua</TabsTrigger>
              <TabsTrigger value="credit">Ada kredit</TabsTrigger>
              <TabsTrigger value="potong">Ada potong gaji</TabsTrigger>
            </TabsList>
          </Tabs>
        }
        actions={r => <>
          <Button size="sm" variant="ghost" onClick={() => showNotes(r)}><FileText /> Nota</Button>
          {can('payments') && r.credit > 0 && <Button size="sm" variant="outline" onClick={() => setPaying(r)}><Banknote /> Terima pelunasan</Button>}
        </>}
      />

      <Dialog open={!!open} onOpenChange={o => !o && setOpen(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Utang {open?.label}</DialogTitle>
            <DialogDescription>Kredit {rp(open?.credit)} · potong gaji {rp(open?.potong)}</DialogDescription>
          </DialogHeader>
          {!open || notes?.contact !== open.id ? <Loader2 className="mx-auto my-6 animate-spin text-muted-foreground" /> : (
            <div className="max-h-[60vh] overflow-y-auto">
              <Table>
                <TableBody>
                  {notes!.sales.map(s => (
                    <TableRow key={s.id}>
                      {approver && <TableCell className="w-8 align-top">{s.payment === 'credit' && (
                        <Checkbox aria-label={`Pilih ${s.number}`} checked={picked.includes(s.id)} onCheckedChange={v => toggle(s.id, !!v)} />
                      )}</TableCell>}
                      <TableCell className="align-top whitespace-nowrap"><Link href={route('kantin.sales.show', s.id)} className="font-mono text-xs hover:underline">{s.number}</Link><div className="text-xs text-muted-foreground">{s.dateLabel}</div></TableCell>
                      <TableCell className="whitespace-normal">{s.items}</TableCell>
                      <TableCell><span className={statusClass(s.payment)}>{s.status}</span></TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{rp(s.total)}</TableCell>
                    </TableRow>
                  ))}
                  {notes!.other.map(d => (
                    <TableRow key={`d${d.id}`}>
                      {approver && <TableCell />}
                      <TableCell className="text-xs text-muted-foreground">{d.dateLabel}</TableCell>
                      <TableCell colSpan={2}>{d.note}</TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{rp(d.amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter><TableRow><TableCell colSpan={approver ? 4 : 3}>Total</TableCell><TableCell className="text-right tabular-nums">{rp(open?.owed)}</TableCell></TableRow></TableFooter>
              </Table>
            </div>
          )}
          {approver && open && open.credit > 0 && (
            <p className="text-xs text-muted-foreground">Centang nota kredit yang orang ini setuju dipotong dari gajinya, lalu pindahkan ke potong gaji. Kasir hanya bisa mencatat kredit.</p>
          )}
          <DialogFooter>
            {approver && picked.length > 0 && <Button variant="outline" onClick={() => setConfirming(true)}><Scissors /> Potong gaji {rp(pickedTotal)}</Button>}
            {can('payments') && open && open.credit > 0 && <Button variant="outline" onClick={() => (setPaying(open), setOpen(null))}><Banknote /> Terima pelunasan</Button>}
            <Button onClick={() => setOpen(null)}>Tutup</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!paying} onOpenChange={o => !o && setPaying(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pelunasan kredit {paying?.label}</DialogTitle>
            <DialogDescription>Terima tunai {rp(paying?.credit)} untuk semua kredit kantin yang belum dibayar. Potong gaji tidak ikut: itu dinetkan di slip.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaying(null)}>Batal</Button>
            <Button disabled={busy} onClick={() => router.post(route('kantin.debts.pay', paying!.id), {}, {
              preserveScroll: true, onStart: () => setBusy(true), onFinish: () => (setBusy(false), setPaying(null)),
            })}>{busy && <Loader2 className="animate-spin" />} Terima {rp(paying?.credit)}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Confirm open={confirming} title={`Pindahkan ${picked.length} nota ke potong gaji?`}
        description={`${open?.label} · ${rp(pickedTotal)} dipotong di ${open?.kind === 'Sopir' ? 'slip sopir' : 'slip gaji'} berikutnya. Nama Anda dicatat sebagai yang menyetujui.`}
        confirmLabel="Ya, potong gaji" onConfirm={toPotong} onCancel={() => setConfirming(false)} />
    </AppLayout>
  )
}
