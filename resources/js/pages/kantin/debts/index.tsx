import { Link, router } from '@inertiajs/react'
import { Banknote, FileText, Loader2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Confirm } from '@/components/confirm'
import { DataTable, type Column } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableFooter, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { rp } from '@/lib/format'
import type { Paginated } from '@/types'
import { statusClass, type SaleRow } from '../parts'
import { useCan } from '@/lib/can'

type Row = { id: number; label: string; kind: string; credit: number }
type Notes = { contact: number; sales: SaleRow[] }
type Settled = { contactId: number; label: string; paidAt: string; when: string; notes: number; amount: number }
type Props = {
  rows: Paginated<Row>
  totals: { people: number; credit: number }
  filters: { q?: string; sort?: string; dir?: string }
  notes?: Notes
  settled: Settled[]
}

/** Where the person's kredit can be deducted, if whoever makes that pay run ticks them. */
const PAY_RUN: Record<string, string> = { Sopir: 'Slip sopir', Mekanik: 'Komisi mekanik', Mitra: 'Settlement mitra' }

export default function Debts({ rows, totals: t, filters, notes, settled }: Props) {
  const can = useCan()
  const [open, setOpen] = useState<Row | null>(null)
  const [paying, setPaying] = useState<Row | null>(null)
  const [busy, setBusy] = useState(false)
  const [undoing, setUndoing] = useState<Settled | null>(null)
  const showNotes = (r: Row) => {
    setOpen(r)
    router.reload({ only: ['notes'], data: { contact: r.id } })
  }

  const columns: Column<Row>[] = [
    { key: 'name', label: 'Nama', sortable: true, render: r => <button type="button" className="text-left font-medium hover:underline" onClick={() => showNotes(r)}>{r.label}</button> },
    { key: 'kind', label: 'Jenis', render: r => <span className="text-muted-foreground">{r.kind}</span> },
    { key: 'credit', label: 'Kredit', align: 'right', sortable: true, render: r => <b>{rp(r.credit)}</b> },
    { key: 'payrun', label: 'Bisa dipotong di', render: r => <span className="text-muted-foreground">{PAY_RUN[r.kind] ?? '– (bayar tunai)'}</span> },
  ]

  return (
    <AppLayout
      title="Siapa Berutang"
      active="Laporan"
      description={<>Kredit kantin <b className="text-foreground">{rp(t.credit)}</b> dari {t.people} orang. Dibayar tunai di sini, atau dipotong saat slip sopir, settlement mitra atau komisi mekanik dibuat, jika pembuatnya mencentang orang itu.</>}
    >
      <DataTable
        rows={rows}
        columns={columns}
        filters={filters}
        searchPlaceholder="Cari kode, nama…"
        empty="Tidak ada yang berutang."
        actions={r => <>
          <Button size="sm" variant="ghost" onClick={() => showNotes(r)}><FileText /> Nota</Button>
          {can('payments') && <Button size="sm" variant="outline" onClick={() => setPaying(r)}><Banknote /> Terima pelunasan</Button>}
        </>}
      />

      {can('payments') && settled.length > 0 && (
        <Card className="gap-0 py-0">
          <CardHeader className="border-b py-4">
            <CardTitle>Pelunasan 30 hari terakhir</CardTitle>
            <CardDescription>Salah orang atau belum benar-benar dibayar? Batalkan, notanya kembali belum dibayar.</CardDescription>
          </CardHeader>
          <Table>
            <TableBody>
              {settled.map(s => (
                <TableRow key={`${s.contactId}-${s.paidAt}`}>
                  <TableCell className="pl-4 whitespace-nowrap text-muted-foreground">{s.when}</TableCell>
                  <TableCell className="font-medium">{s.label}</TableCell>
                  <TableCell className="text-muted-foreground">{s.notes} nota</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{rp(s.amount)}</TableCell>
                  <TableCell className="pr-4 text-right"><Button size="sm" variant="ghost" onClick={() => setUndoing(s)}><Undo2 /> Batalkan</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Confirm
        open={!!undoing}
        destructive
        title={`Batalkan pelunasan ${undoing?.label}?`}
        description={`${undoing?.notes} nota senilai ${rp(undoing?.amount)} kembali belum dibayar dan muncul lagi di Siapa Berutang. Tercatat di Riwayat Perubahan.`}
        confirmLabel="Batalkan pelunasan"
        onCancel={() => setUndoing(null)}
        onConfirm={() => router.post(route('kantin.debts.unpay', undoing!.contactId), { paid_at: undoing!.paidAt }, { preserveScroll: true, onFinish: () => setUndoing(null) })}
      />

      <Dialog open={!!open} onOpenChange={o => !o && setOpen(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Kredit {open?.label}</DialogTitle>
            <DialogDescription>{rp(open?.credit)} belum dibayar</DialogDescription>
          </DialogHeader>
          {!open || notes?.contact !== open.id ? <Loader2 className="mx-auto my-6 animate-spin text-muted-foreground" /> : (
            <div className="max-h-[60vh] overflow-y-auto">
              <Table>
                <TableBody>
                  {notes!.sales.map(s => (
                    <TableRow key={s.id}>
                      <TableCell className="align-top whitespace-nowrap"><Link href={route('kantin.sales.show', s.id)} className="font-mono text-xs hover:underline">{s.number}</Link><div className="text-xs text-muted-foreground">{s.dateLabel}</div></TableCell>
                      <TableCell className="whitespace-normal">{s.items}</TableCell>
                      <TableCell><span className={statusClass(s.payment)}>{s.status}</span></TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{rp(s.total)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter><TableRow><TableCell colSpan={3}>Total</TableCell><TableCell className="text-right tabular-nums">{rp(open?.credit)}</TableCell></TableRow></TableFooter>
              </Table>
            </div>
          )}
          <DialogFooter>
            {can('payments') && open && <Button variant="outline" onClick={() => (setPaying(open), setOpen(null))}><Banknote /> Terima pelunasan</Button>}
            <Button onClick={() => setOpen(null)}>Tutup</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!paying} onOpenChange={o => !o && setPaying(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pelunasan kredit {paying?.label}</DialogTitle>
            <DialogDescription>Terima tunai {rp(paying?.credit)} untuk semua kredit kantin yang belum dibayar.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaying(null)}>Batal</Button>
            <Button disabled={busy} onClick={() => router.post(route('kantin.debts.pay', paying!.id), {}, {
              preserveScroll: true, onStart: () => setBusy(true), onFinish: () => (setBusy(false), setPaying(null)),
            })}>{busy && <Loader2 className="animate-spin" />} Terima {rp(paying?.credit)}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  )
}
