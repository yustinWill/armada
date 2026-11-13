import { Link } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { Gauge, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Field } from '@/components/field'
import { Pick } from '@/components/pick'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { num, rp, today } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Option } from '@/types'

export type Route = { id: number; code: string; origin_id: number; destination_id: number; km: number; standard_liters: number; default_wage: number; way: string; wages: { truck_id: number; amount: number }[] }
export type Props = { routes: Route[]; options: { trucks: Option[]; places: (Option & { kind: string })[] } }

export default function Routes({ routes, options }: Props) {
  const can = useCan()
  const [editing, setEditing] = useState<Route | 'new' | null>(null)
  const [calibrating, setCalibrating] = useState(false)
  return (
    <AppLayout title="Rute & Upah" active="Master" description="Jarak, standar solar per ritase, dan upah sopir per truk di tiap rute."
      actions={can('masters') && <>
        <Button variant="outline" onClick={() => setCalibrating(true)}><Gauge /> Kalibrasi standar solar</Button>
        <Button onClick={() => setEditing('new')}><Plus /> Tambah rute</Button>
      </>}>
      <Card className="gap-0 overflow-hidden py-0">
        <Table>
          <TableHeader className="bg-muted/50"><TableRow>
            <TableHead className="pl-4">Kode</TableHead><TableHead>Rute</TableHead><TableHead className="text-right">Jarak</TableHead><TableHead className="text-right">Standar solar</TableHead>
            <TableHead className="text-right">L/km</TableHead><TableHead className="text-right">Upah standar</TableHead><TableHead className="text-right">Upah khusus</TableHead><TableHead className="pr-4" />
          </TableRow></TableHeader>
          <TableBody>{routes.map(r => (
            <TableRow key={r.id}>
              <TableCell className="pl-4 font-semibold"><Link href={route('hauling.routes.show', r.id)} className="text-primary hover:underline">{r.code}</Link></TableCell><TableCell>{r.way}</TableCell>
              <TableCell className="text-right tabular-nums">{num(r.km)} km</TableCell><TableCell className="text-right tabular-nums">{num(r.standard_liters)} L</TableCell>
              <TableCell className="text-right tabular-nums">{num(r.standard_liters / r.km, 2)}</TableCell><TableCell className="text-right tabular-nums">{rp(r.default_wage)}</TableCell>
              <TableCell className="text-right text-muted-foreground">{r.wages.length ? `${r.wages.length} truk` : '–'}</TableCell>
              <TableCell className="pr-4 text-right">{can('masters') && <Button size="icon-sm" variant="ghost" aria-label="Ubah" onClick={() => setEditing(r)}><Pencil /></Button>}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      </Card>
      {editing && <RouteForm route={editing === 'new' ? null : editing} options={options} onClose={() => setEditing(null)} />}
      {calibrating && <Calibrate onClose={() => setCalibrating(false)} />}
    </AppLayout>
  )
}

export function RouteForm({ route: r, options, onClose }: { route: Route | null; options: Props['options']; onClose: () => void }) {
  const form = useForm({
    code: r?.code ?? '', origin_id: r?.origin_id ?? null as number | null, destination_id: r?.destination_id ?? null as number | null,
    km: String(r?.km ?? ''), standard_liters: String(r?.standard_liters ?? ''), default_wage: String(r?.default_wage ?? ''),
    wages: (r?.wages ?? []).map(w => ({ truck_id: w.truck_id as number | null, amount: String(w.amount) })),
  })
  const d = form.data
  const err = form.errors as Record<string, string>
  const setWage = (i: number, patch: Partial<{ truck_id: number | null; amount: string }>) => form.setData('wages', d.wages.map((w, j) => (j === i ? { ...w, ...patch } : w)))
  const submit = (e: React.FormEvent) => (e.preventDefault(), r ? form.put(route('hauling.routes.update', r.id), { onSuccess: onClose }) : form.post(route('hauling.routes.store'), { onSuccess: onClose }))
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader><DialogTitle>{r ? `Ubah ${r.code}` : 'Tambah rute'}</DialogTitle><DialogDescription>Perubahan berlaku untuk surat tugas baru; yang sudah terbit tetap.</DialogDescription></DialogHeader>
        <form id="route-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
          <Field label="Kode" required error={err.code}><Input value={d.code} onChange={e => form.setData('code', e.target.value)} /></Field>
          <Field label="Dari (pit)" required error={err.origin_id}><Pick options={options.places.filter(p => p.kind === 'pit')} value={d.origin_id} onChange={v => form.setData('origin_id', v as number | null)} /></Field>
          <Field label="Ke (pelabuhan)" required error={err.destination_id}><Pick options={options.places.filter(p => p.kind === 'port')} value={d.destination_id} onChange={v => form.setData('destination_id', v as number | null)} /></Field>
          <Field label="Jarak (km)" required error={err.km}><Input type="number" value={d.km} onChange={e => form.setData('km', e.target.value)} /></Field>
          <Field label="Standar solar per ritase (L)" required error={err.standard_liters}><Input type="number" value={d.standard_liters} onChange={e => form.setData('standard_liters', e.target.value)} /></Field>
          <Field label="Upah standar (Rp)" required error={err.default_wage} hint="Bila truk tidak punya upah sendiri"><Input type="number" value={d.default_wage} onChange={e => form.setData('default_wage', e.target.value)} /></Field>
        </form>
        <div className="grid gap-2">
          <div className="text-sm font-medium">Upah per truk</div>
          {d.wages.map((w, i) => (
            <div key={i} className="grid grid-cols-[1fr_12rem_auto] items-start gap-2">
              <Field label="" error={err[`wages.${i}.truck_id`]}><Pick options={options.trucks} value={w.truck_id} onChange={v => setWage(i, { truck_id: v as number | null })} placeholder="Cari truk…" /></Field>
              <Field label="" error={err[`wages.${i}.amount`]}><Input type="number" value={w.amount} onChange={e => setWage(i, { amount: e.target.value })} placeholder="Rp" /></Field>
              <Button variant="ghost" size="icon" className="mt-2.5 text-destructive" aria-label="Hapus" onClick={() => form.setData('wages', d.wages.filter((_, j) => j !== i))}><Trash2 /></Button>
            </div>
          ))}
          <Button variant="outline" size="sm" className="w-fit" onClick={() => form.setData('wages', [...d.wages, { truck_id: null, amount: '' }])}><Plus /> Tambah truk</Button>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" form="route-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type Change = { code: string; id: number; way: string; old: number; new: number; trips: number }

/**
 * Kalibrasi standar solar with a preview (user, 2026-11-13: "what does this do?"): each route's standard against what
 * its trips actually used in the range, before anything changes; routes measured on few trips can be left out.
 */
function Calibrate({ onClose }: { onClose: () => void }) {
  const ago = new Date(Date.now() - 60 * 864e5).toLocaleDateString('sv-SE')
  const form = useForm({ from: ago, to: today(), routes: [] as string[] })
  const [rows, setRows] = useState<Change[] | null>(null)
  useEffect(() => {
    setRows(null)
    const t = setTimeout(() => fetch(route('hauling.routes.calibrate-preview', { from: form.data.from, to: form.data.to }), { headers: { Accept: 'application/json' } })
      .then(r => r.json()).then((list: Change[]) => (setRows(list), form.setData('routes', list.filter(c => c.trips >= FEW && c.new !== c.old).map(c => c.code)))), 300)
    return () => clearTimeout(t)
  }, [form.data.from, form.data.to])
  const max = Math.max(1, ...(rows ?? []).flatMap(c => [c.old, c.new]))
  const picked = form.data.routes
  const toggle = (code: string, on: boolean) => form.setData('routes', on ? [...picked, code] : picked.filter(c => c !== code))
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Kalibrasi standar solar</DialogTitle>
          <DialogDescription>
            Standar solar tiap rute diganti dengan rata-rata liter yang benar-benar dipakai per ritase pada rentang ini, dihitung dari klaim solar
            (klaim untuk beberapa ritase dibagi menurut standarnya). Hanya surat tugas baru yang memakai standar baru; yang sudah terbit tetap.
            Standar menentukan batas toleransi, jadi juga jumlah Potong.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Dari" error={form.errors.from}><Input type="date" value={form.data.from} onChange={e => form.setData('from', e.target.value)} /></Field>
          <Field label="Sampai" error={form.errors.to}><Input type="date" value={form.data.to} onChange={e => form.setData('to', e.target.value)} /></Field>
        </div>
        {rows === null ? <Loader2 className="mx-auto my-6 animate-spin text-muted-foreground" />
          : rows.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">Tidak ada ritase berklaim solar pada rentang ini.</p> : (
            <div className="max-h-[50vh] overflow-y-auto rounded-lg border">
              <table className="w-full text-sm tabular-nums">
                <thead className="sticky top-0 bg-background text-xs text-muted-foreground"><tr className="border-b">
                  <th className="w-8 px-2 py-2" /><th className="px-2 py-2 text-left font-normal">Rute</th><th className="px-2 py-2 text-right font-normal">Ritase</th>
                  <th className="px-2 py-2 text-left font-normal">Standar sekarang → terukur</th><th className="px-2 py-2 text-right font-normal">Perubahan</th>
                </tr></thead>
                <tbody>{rows.map(c => {
                  const d = c.new - c.old, few = c.trips < FEW
                  return (
                    <tr key={c.code} className="border-b last:border-0">
                      <td className="px-2 py-2"><Checkbox checked={picked.includes(c.code)} disabled={c.new === c.old} onCheckedChange={v => toggle(c.code, !!v)} aria-label={`Ubah ${c.code}`} /></td>
                      <td className="px-2 py-2"><div className="font-medium">{c.code}</div><div className="text-xs text-muted-foreground">{c.way}</div></td>
                      <td className="px-2 py-2 text-right">{num(c.trips)}{few && <div className="text-xs text-amber-700 dark:text-amber-300">sedikit</div>}</td>
                      <td className="px-2 py-2">
                        <div className="grid gap-0.5">
                          <div className="flex items-center gap-2"><span className="h-2 rounded-full bg-muted-foreground/40" style={{ width: `${(c.old / max) * 100}%` }} /><span className="text-xs whitespace-nowrap text-muted-foreground">{num(c.old)} L</span></div>
                          <div className="flex items-center gap-2"><span className="h-2 rounded-full bg-sky-500" style={{ width: `${(c.new / max) * 100}%` }} /><span className="text-xs font-medium whitespace-nowrap">{num(c.new)} L</span></div>
                        </div>
                      </td>
                      <td className={cn('px-2 py-2 text-right whitespace-nowrap', d > 0 ? 'text-red-600' : d < 0 ? 'text-emerald-600' : 'text-muted-foreground')}>
                        {d === 0 ? 'sama' : <>{d > 0 ? '+' : '−'}{num(Math.abs(d))} L<div className="text-xs">{d > 0 ? '+' : '−'}{num(Math.abs(d / (c.old || 1)) * 100, 1)}%</div></>}
                      </td>
                    </tr>
                  )
                })}</tbody>
              </table>
            </div>
          )}
        {rows && rows.length > 0 && <p className="text-xs text-muted-foreground">Abu = standar sekarang, biru = rata-rata terukur. Rute dengan kurang dari {FEW} ritase tidak dicentang: rata-ratanya belum bisa dipegang.</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button disabled={form.processing || !picked.length} onClick={() => form.post(route('hauling.routes.calibrate'), { onSuccess: onClose })}>
            {form.processing && <Loader2 className="animate-spin" />} Terapkan ke {num(picked.length)} rute
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Fewer measured trips than this and a route's average is left unticked. */
const FEW = 5
