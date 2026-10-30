import { router } from '@inertiajs/react'
import { Check, CheckCheck } from 'lucide-react'
import { useState } from 'react'
import { KantinDebts } from '@/components/kantin-debts'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Option } from '@/types'
import { useCan } from '@/lib/can'

type Row = {
  id: number; mechanic: string; service_lines: number; days: number; occupancy: number; fees: number; recap: number
  share: number; deductions: number; net: number; kantin: number; posted: boolean; paid: boolean; commission_id: number | null
}
type Props = { period: { id: string; name: string } | null; rows: Row[]; periods: Option[]; mechanicShare: number }

const STATUS = {
  paid: ['Dibayar', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'],
  posted: ['Hutang', 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'],
  open: ['Belum diposting', 'bg-muted text-muted-foreground'],
} as const

export default function Commissions({ period, rows, periods, mechanicShare }: Props) {
  const can = useCan()
  const [confirm, setConfirm] = useState<'post' | Row | null>(null)
  const [kantin, setKantin] = useState<number[]>([])
  const unposted = rows.filter(r => !r.posted && r.share > 0).length
  const owing = rows.filter(r => !r.posted && r.share > 0 && r.kantin > 0).map(r => ({ id: r.id, label: r.mechanic, amount: r.kantin }))
  const total = (k: 'service_lines' | 'share' | 'deductions' | 'net') => rows.reduce((s, r) => s + r[k], 0)
  const done = { preserveScroll: true, onSuccess: () => setConfirm(null) }

  return (
    <AppLayout title="Komisi Mekanik" active="Periode"
      description={`Komisi = ${num(mechanicShare * 100)}% × fee jasa yang dikerjakan (dibagi rata antar mekanik satu jasa) + rekap sheet sebelum sistem. Bersih = komisi − potongan terbuka − utang kantin yang dicentang saat posting.`}
      actions={can('period') && <Button disabled={!period || !unposted} onClick={() => (setKantin([]), setConfirm('post'))}><CheckCheck /> Posting komisi periode</Button>}>
      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-wrap items-center gap-3 border-b p-3">
          <Select items={periods} value={period?.id ?? ''} onValueChange={v => router.get(location.pathname, { period: String(v) }, { preserveState: true, replace: true })}>
            <SelectTrigger className="w-64"><SelectValue placeholder="Pilih periode" /></SelectTrigger>
            <SelectContent>{periods.map(p => <SelectItem key={p.value} value={String(p.value)}>{p.label}</SelectItem>)}</SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground">{unposted ? `${unposted} mekanik belum diposting` : 'Semua komisi periode ini sudah diposting'}</span>
        </div>
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Mekanik</TableHead><TableHead className="text-right">Jasa</TableHead><TableHead className="text-right">Hari kerja</TableHead>
            <TableHead className="text-right">Okupansi</TableHead><TableHead className="text-right">Komisi {num(mechanicShare * 100)}%</TableHead>
            <TableHead className="text-right">Potongan</TableHead><TableHead className="text-right">Utang kantin</TableHead><TableHead className="text-right">Bersih</TableHead><TableHead>Status</TableHead><TableHead className="pr-4" />
          </TableRow></TableHeader>
          <TableBody>
            {rows.length === 0 && <TableRow><TableCell colSpan={10} className="py-10 text-center text-muted-foreground">Belum ada periode.</TableCell></TableRow>}
            {rows.map(r => {
              const [label, tone] = STATUS[r.paid ? 'paid' : r.posted ? 'posted' : 'open']
              return (
                <TableRow key={r.id}>
                  <TableCell className="pl-4 font-medium">{r.mechanic}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(r.service_lines)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(r.days)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(r.occupancy * 100)}%</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {rp(r.share)}
                    {r.recap > 0 && !r.posted && <div className="text-xs text-muted-foreground">rekap sheet {rp(r.recap)}</div>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{r.deductions ? rp(-r.deductions) : '–'}</TableCell>
                  <TableCell className="text-right text-muted-foreground tabular-nums" title="Dipotong hanya jika dicentang saat posting">{!r.posted && r.kantin ? rp(r.kantin) : '–'}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{rp(r.net)}</TableCell>
                  <TableCell><span className={cn('rounded-md px-2 py-0.5 text-xs font-medium', tone)}>{label}</span></TableCell>
                  <TableCell className="pr-4 text-right">{can('period') && r.posted && !r.paid && <Button size="sm" variant="outline" onClick={() => setConfirm(r)}><Check /> Tandai dibayar</Button>}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
          {rows.length > 0 && (
            <TableFooter><TableRow>
              <TableCell className="pl-4">Total</TableCell><TableCell className="text-right tabular-nums">{num(total('service_lines'))}</TableCell><TableCell colSpan={2} />
              <TableCell className="text-right tabular-nums">{rp(total('share'))}</TableCell><TableCell className="text-right tabular-nums">{rp(-total('deductions'))}</TableCell><TableCell />
              <TableCell className="text-right tabular-nums">{rp(total('net'))}</TableCell><TableCell colSpan={2} />
            </TableRow></TableFooter>
          )}
        </Table>
      </Card>

      <Dialog open={!!confirm} onOpenChange={o => !o && setConfirm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirm === 'post' ? `Posting komisi ${period?.name}?` : `Komisi ${typeof confirm === 'object' && confirm?.mechanic} sudah dibayar?`}</DialogTitle>
            <DialogDescription>{confirm === 'post'
              ? 'Komisi dibekukan sebagai hutang ke mekanik, dan potongan terbuka mereka (bengkel, dll.) ditutup.'
              : typeof confirm === 'object' && confirm && `Bersih ${rp(confirm.net)} ditandai dibayar.`}</DialogDescription>
          </DialogHeader>
          {confirm === 'post' && <KantinDebts people={owing} value={kantin} onChange={setKantin} />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)}>Tidak</Button>
            <Button onClick={() => confirm === 'post'
              ? router.post(route('workshop.commissions.post'), { period: period!.id, kantin }, done)
              : router.post(route('workshop.commissions.pay', (confirm as Row).commission_id!), {}, done)}>Ya</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  )
}
