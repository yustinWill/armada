import { Link, useForm } from '@inertiajs/react'
import { Loader2, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Field } from '@/components/field'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { num, today } from '@/lib/format'
import { cn } from '@/lib/utils'

type Part = { id: number; label: string; onHand: number }

export default function CreateOpname({ parts }: { parts: Part[] }) {
  const form = useForm({ date: today(), counted_by: '', counts: parts.map(p => ({ item_id: p.id, counted: '' })) })
  const [q, setQ] = useState('')
  const errors = form.errors as Record<string, string | undefined>
  const shown = useMemo(() => parts.map((p, i) => ({ ...p, i })).filter(p => p.label.toLowerCase().includes(q.toLowerCase())), [parts, q])
  const counted = form.data.counts.filter(c => c.counted !== '').length

  return (
    <AppLayout title="Opname baru" active="Persediaan" description="Kosongkan barang yang tidak dihitung. Stok sistem di sini per hari ini; saat posting dihitung per tanggal hitung."
      actions={<>
        <Button variant="outline" render={<Link href={route('workshop.opnames.index')} />}>Batal</Button>
        <Button type="submit" form="opname-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Posting {counted ? `(${counted} barang)` : ''}</Button>
      </>}>
      <form id="opname-form" onSubmit={e => (e.preventDefault(), form.post(route('workshop.opnames.store')))} className="grid gap-5">
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <Field label="Tanggal hitung" required error={errors.date}><Input type="date" max={today()} value={form.data.date} onChange={e => form.setData('date', e.target.value)} /></Field>
            <Field label="Dihitung oleh" error={errors.counted_by} className="sm:col-span-2">
              <Input value={form.data.counted_by} placeholder="Mis. admin gudang + 1 mekanik" onChange={e => form.setData('counted_by', e.target.value)} />
            </Field>
          </CardContent>
        </Card>
        <Card className="gap-0 overflow-hidden py-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
            <span className={cn('text-sm', errors.counts ? 'text-destructive' : 'text-muted-foreground')}>{errors.counts ?? `${num(parts.length)} suku cadang · ${counted} dihitung`}</span>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
              <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari barang…" className="w-64 pl-8" />
            </div>
          </div>
          <Table>
            <TableHeader className="bg-muted/50"><TableRow>
              <TableHead className="pl-4">Barang</TableHead><TableHead className="text-right">Stok sistem</TableHead><TableHead className="w-40">Hitung fisik</TableHead><TableHead className="pr-4 text-right">Selisih</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {shown.map(p => {
                const c = form.data.counts[p.i].counted
                const diff = c === '' ? null : Number(c) - p.onHand
                return (
                  <TableRow key={p.id}>
                    <TableCell className="pl-4">{p.label}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(p.onHand, 2)}</TableCell>
                    <TableCell>
                      <Input type="number" step="any" min={0} value={c} aria-invalid={!!errors[`counts.${p.i}.counted`] || undefined}
                        onChange={e => form.setData('counts', form.data.counts.map((x, j) => (j === p.i ? { ...x, counted: e.target.value } : x)))} />
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      {diff !== null && <span className={cn('rounded-md px-2 py-0.5 text-xs font-medium tabular-nums', diff === 0
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : diff < 0 ? 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300')}>
                        {diff === 0 ? 'cocok' : (diff > 0 ? '+' : '') + num(diff, 2)}
                      </span>}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      </form>
    </AppLayout>
  )
}
