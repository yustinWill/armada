import { Link } from '@inertiajs/react'
import { useForm } from '@/lib/use-form'
import { AlertTriangle, Info, Loader2, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Field } from '@/components/field'
import { Pick } from '@/components/pick'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { toast } from 'sonner'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Option } from '@/types'
import { PickMany } from '../pick-many'
import { VehicleForm, type OwnerOptions } from '../vehicles/vehicle-form'

type Id = number | string
type Line = { item_id: Id | null; qty: number | string; price: number | string; mechanics: Id[] }
type Data = {
  vehicle_id: number | null; driver_id: number | null; in_at: string; out_at: string; payment: string; due_on: string
  contact_id: number | null; complaint: string; mechanics: Id[]; parts: Line[]; services: Line[]
}
type Options = OwnerOptions & {
  vehicles: (Option & { code: string; type: string; ownerId: number | null; partner: boolean })[]
  drivers: Option[]; billable: Option[]; mechanics: Option[]
  parts: (Option & { price: number; onHand: number; avgCost: number; service: number | null })[]
  services: (Option & { price: number })[]
  payments: Record<string, string>; creditDays: number; mechanicShare: number
}
type Props = { workOrder: (Data & { id: number; number: string }) | null; options: Options }

const now = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
const amount = (l: Line) => Number(l.qty) * Number(l.price)
const sum = (lines: Line[]) => lines.reduce((s, l) => s + amount(l), 0)

/** phone: a line stacks into labelled fields (each cell's data-label); the header row is hidden there */
const PHONE_ROW = 'align-top max-md:grid max-md:grid-cols-2 max-md:gap-x-3 max-md:gap-y-2 max-md:p-3 max-md:[&>td]:p-0 max-md:[&>td]:text-left max-md:[&>td]:whitespace-normal max-md:[&>td]:before:block max-md:[&>td]:before:text-xs max-md:[&>td]:before:text-muted-foreground max-md:[&>td]:before:content-[attr(data-label)]'

export default function WorkOrderForm({ workOrder, options: o }: Props) {
  const form = useForm<Data>(workOrder ?? {
    vehicle_id: null, driver_id: null, in_at: now(), out_at: '', payment: 'credit', due_on: '',
    contact_id: null, complaint: '', mechanics: [], parts: [], services: [],
  })
  const d = form.data
  const errors = form.errors as Record<string, string | undefined>
  const vehicle = o.vehicles.find(v => v.value === d.vehicle_id)
  const [addingVehicle, setAddingVehicle] = useState(false)
  const [newCode, setNewCode] = useState<string | null>(null)

  const pickVehicle = (id: number | null) => {
    const v = o.vehicles.find(x => x.value === id)
    form.setData(x => ({ ...x, vehicle_id: id, contact_id: v && v.type !== 'internal' ? v.ownerId : null, payment: 'credit' })) // a hauling truck bills Hauling
  }
  useEffect(() => { // the quick-added vehicle arrives with the reloaded options
    const v = newCode && o.vehicles.find(x => x.code === newCode)
    if (v) (pickVehicle(v.value as number), setNewCode(null))
  }, [o.vehicles, newCode])

  const setLine = (kind: 'parts' | 'services', i: number, patch: Partial<Line>) =>
    form.setData(kind, d[kind].map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const addLine = (kind: 'parts' | 'services') =>
    form.setData(kind, [...d[kind], { item_id: null, qty: 1, price: 0, mechanics: kind === 'services' ? d.mechanics : [] }])
  const removeLine = (kind: 'parts' | 'services', i: number) => form.setData(kind, d[kind].filter((_, j) => j !== i))
  /** A part with a default service (Barang & Stok, "Jasa pasang") brings that service line too, once per work order. */
  const pickPart = (i: number, id: Option['value'] | null) => {
    const part = o.parts.find(p => p.value === id)
    const service = part?.service ? o.services.find(s => s.value === part.service) : undefined
    form.setData(x => ({
      ...x,
      parts: x.parts.map((l, j) => (j === i ? { ...l, item_id: id, price: part?.price ?? l.price } : l)),
      services: service && !x.services.some(l => l.item_id === service.value)
        ? [...x.services, { item_id: service.value, qty: 1, price: service.price, mechanics: x.mechanics }] : x.services,
    }))
    service && !d.services.some(l => l.item_id === service.value) && toast.info(`${service.label} ikut ditambahkan di Jasa.`)
  }

  const submit = () => (workOrder ? form.put(route('workshop.work-orders.update', workOrder.id)) : form.post(route('workshop.work-orders.store')))
  const cancelHref = workOrder ? route('workshop.work-orders.show', workOrder.id) : route('workshop.work-orders.index')

  return (
    <AppLayout
      title={workOrder ? `Ubah ${workOrder.number}` : 'Kendaraan masuk'}
      active="Harian"
      description="Keluar kosong = masih di bengkel. Diisi = selesai: stok keluar dan faktur diposting."
      actions={<>
        <Button variant="outline" render={<Link href={cancelHref} />}>Batal</Button>
        <Button type="submit" form="wo-form" disabled={form.processing}>{form.processing && <Loader2 className="animate-spin" />} Simpan</Button>
      </>}
    >
      <form id="wo-form" onSubmit={e => (e.preventDefault(), submit())} className="grid gap-5">
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Kendaraan" required error={errors.vehicle_id} className="sm:col-span-2">
              <div className="flex gap-2">
                <div className="flex-1"><Pick options={o.vehicles} value={d.vehicle_id} onChange={v => pickVehicle(v as number | null)} placeholder="Cari plat…" invalid={!!errors.vehicle_id} /></div>
                <Button type="button" variant="outline" size="icon" aria-label="Tambah kendaraan" onClick={() => setAddingVehicle(true)}><Plus /></Button>
              </div>
            </Field>
            <Field label="Sopir" error={errors.driver_id}>
              <Pick options={o.drivers} value={d.driver_id} onChange={v => form.setData('driver_id', v as number | null)} placeholder="Cari sopir…" />
            </Field>
            <Field label="Mekanik" error={errors.mechanics} hint="Yang mengerjakan sekarang (papan mekanik)">
              <PickMany options={o.mechanics} value={d.mechanics} onChange={v => form.setData('mechanics', v)} placeholder="Belum ditugaskan" />
            </Field>
            <Field label="Masuk" required error={errors.in_at}>
              <Input type="datetime-local" value={d.in_at} onChange={e => form.setData('in_at', e.target.value)} />
            </Field>
            <Field label="Keluar" error={errors.out_at}
              hint={d.out_at ? 'Selesai: stok keluar dan faktur diposting saat simpan.' : <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => form.setData('out_at', now())}>Keluar sekarang</button>}>
              <Input type="datetime-local" value={d.out_at} onChange={e => form.setData('out_at', e.target.value)} />
            </Field>
            <Field label="Pembayaran" required error={errors.payment}>
              <Select items={Object.entries(o.payments).map(([value, label]) => ({ value, label }))} value={d.payment} onValueChange={v => form.setData('payment', String(v))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(o.payments).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            {d.payment === 'credit' ? (
              <Field label="Jatuh tempo" error={errors.due_on} hint={`Kosong = ${o.creditDays} hari dari tanggal keluar`}>
                <Input type="date" value={d.due_on} onChange={e => form.setData('due_on', e.target.value)} />
              </Field>
            ) : <div className="hidden lg:block" />}
            <Field label="Ditagih ke" required={d.payment === 'potong'} error={errors.contact_id} className="sm:col-span-2"
              hint={d.payment === 'potong' ? 'Yang dipotong di slip / settlement berikut.' : undefined}>
              <Pick options={o.billable} value={d.contact_id} onChange={v => form.setData('contact_id', v as number | null)}
                placeholder="[HL] Armada Hauling (antar-perusahaan)" invalid={!!errors.contact_id} />
            </Field>
            <Field label="Keluhan" error={errors.complaint} className="sm:col-span-2">
              <Textarea rows={2} value={d.complaint} placeholder="Mis. rem bunyi, ban bocor" onChange={e => form.setData('complaint', e.target.value)} />
            </Field>
            {vehicle?.type === 'internal' && (
              <div className="flex gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900 sm:col-span-2 lg:col-span-4 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
                <Info className="mt-0.5 size-4 shrink-0" />
                {vehicle.partner
                  ? 'Truk mitra hauling. Antar-perusahaan: ditagihkan ke [HL] Armada Hauling sebagai biaya truk ini; mitra menanggungnya lewat laba truk di settlement.'
                  : 'Truk Armada Hauling. Antar-perusahaan: faktur ini ditagihkan ke [HL] Armada Hauling dan ditandai ke truk ini (masuk P&L truk).'}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="gap-0 pb-0">
          <CardHeader className="pb-4"><CardTitle>Barang</CardTitle></CardHeader>
          <Table className="max-md:block">
            <TableHeader className="bg-muted/50 max-md:hidden"><TableRow>
              <TableHead className="w-[38%] pl-6">Barang</TableHead><TableHead className="text-right">Stok</TableHead><TableHead className="w-28">Qty</TableHead>
              <TableHead className="w-40">Harga jual</TableHead><TableHead className="text-right">Jumlah</TableHead><TableHead className="text-right">HPP rata²</TableHead><TableHead className="pr-6" />
            </TableRow></TableHeader>
            <TableBody className="max-md:block">
              {d.parts.map((l, i) => {
                const item = o.parts.find(p => String(p.value) === String(l.item_id))
                const e = (f: string) => errors[`parts.${i}.${f}`]
                return (
                  <TableRow key={i} className={PHONE_ROW}>
                    <TableCell data-label="Barang" className="pl-6 max-md:col-span-2">
                      <Pick options={o.parts} value={l.item_id} invalid={!!e('item_id')} placeholder="Cari barang…"
                        onChange={v => pickPart(i, v)} />
                      {e('item_id') && <p className="mt-1 text-xs text-destructive">{e('item_id')}</p>}
                    </TableCell>
                    <TableCell data-label="Stok" className={cn('pt-4 text-right tabular-nums', item && item.onHand < Number(l.qty) && 'font-semibold text-destructive')}>{item ? num(item.onHand, 2) : '–'}</TableCell>
                    <TableCell data-label="Qty"><Input type="number" step="any" min={0} value={l.qty} aria-invalid={!!e('qty') || undefined} onChange={x => setLine('parts', i, { qty: x.target.value })} /></TableCell>
                    <TableCell data-label="Harga jual"><Input type="number" step="any" min={0} value={l.price} aria-invalid={!!e('price') || undefined} onChange={x => setLine('parts', i, { price: x.target.value })} /></TableCell>
                    <TableCell data-label="Jumlah" className="pt-4 text-right tabular-nums">{rp(amount(l))}</TableCell>
                    <TableCell data-label="HPP rata²" className="pt-4 text-right tabular-nums">{!item ? '–' : item.avgCost > 0 ? rp(item.avgCost) : (
                      <Tooltip>
                        <TooltipTrigger render={<span className="inline-flex items-center gap-1 font-medium text-amber-600" />}><AlertTriangle className="size-3.5" /> HPP Rp 0</TooltipTrigger>
                        <TooltipContent>Harga beli belum ada: margin barang ini belum bisa dihitung.</TooltipContent>
                      </Tooltip>
                    )}</TableCell>
                    <TableCell className="pr-6 text-right max-md:col-span-2 max-md:text-right!"><Button type="button" size="icon-sm" variant="ghost" aria-label="Hapus baris" onClick={() => removeLine('parts', i)}><Trash2 /></Button></TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <div className="border-t p-3 pl-6"><Button type="button" variant="outline" size="sm" onClick={() => addLine('parts')}><Plus /> Tambah barang</Button></div>
        </Card>

        <Card className="gap-0 pb-0">
          <CardHeader className="pb-4">
            <CardTitle>Jasa</CardTitle>
            <CardDescription>Bagian mekanik {num(o.mechanicShare * 100)}% dari fee, dibagi rata bila dikerjakan bersama.</CardDescription>
          </CardHeader>
          <Table className="max-md:block">
            <TableHeader className="bg-muted/50 max-md:hidden"><TableRow>
              <TableHead className="w-[28%] pl-6">Jasa</TableHead><TableHead className="w-[26%]">Mekanik</TableHead><TableHead className="w-24">Qty</TableHead>
              <TableHead className="w-40">Fee</TableHead><TableHead className="text-right">Jumlah</TableHead><TableHead className="text-right">Bagian per mekanik</TableHead><TableHead className="pr-6" />
            </TableRow></TableHeader>
            <TableBody className="max-md:block">
              {d.services.map((l, i) => {
                const e = (f: string) => errors[`services.${i}.${f}`]
                return (
                  <TableRow key={i} className={PHONE_ROW}>
                    <TableCell data-label="Jasa" className="pl-6 max-md:col-span-2">
                      <Pick options={o.services} value={l.item_id} invalid={!!e('item_id')} placeholder="Cari jasa…"
                        onChange={v => setLine('services', i, { item_id: v, price: o.services.find(s => s.value === v)?.price ?? l.price })} />
                      {e('item_id') && <p className="mt-1 text-xs text-destructive">{e('item_id')}</p>}
                    </TableCell>
                    <TableCell data-label="Mekanik" className="max-md:col-span-2">
                      <PickMany options={o.mechanics} value={l.mechanics} invalid={!!e('mechanics')} onChange={v => setLine('services', i, { mechanics: v })} placeholder="Pilih mekanik…" />
                      {e('mechanics') && <p className="mt-1 text-xs text-destructive">{e('mechanics')}</p>}
                    </TableCell>
                    <TableCell data-label="Qty"><Input type="number" step="any" min={0} value={l.qty} aria-invalid={!!e('qty') || undefined} onChange={x => setLine('services', i, { qty: x.target.value })} /></TableCell>
                    <TableCell data-label="Fee"><Input type="number" step="any" min={0} value={l.price} aria-invalid={!!e('price') || undefined} onChange={x => setLine('services', i, { price: x.target.value })} /></TableCell>
                    <TableCell data-label="Jumlah" className="pt-4 text-right tabular-nums">{rp(amount(l))}</TableCell>
                    <TableCell data-label="Bagian per mekanik" className="pt-4 text-right tabular-nums">{l.mechanics.length ? rp(amount(l) * o.mechanicShare / l.mechanics.length) : '–'}</TableCell>
                    <TableCell className="pr-6 text-right max-md:col-span-2 max-md:text-right!"><Button type="button" size="icon-sm" variant="ghost" aria-label="Hapus baris" onClick={() => removeLine('services', i)}><Trash2 /></Button></TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <div className="border-t p-3 pl-6"><Button type="button" variant="outline" size="sm" onClick={() => addLine('services')}><Plus /> Tambah jasa</Button></div>
        </Card>

        <Card size="sm">
          <CardContent className="flex flex-wrap items-center justify-end gap-8">
            {[['Barang', sum(d.parts)], ['Jasa', sum(d.services)]].map(([label, v]) => (
              <div key={label} className="text-right"><div className="text-xs text-muted-foreground">{label}</div><div className="tabular-nums">{rp(Number(v))}</div></div>
            ))}
            <div className="text-right"><div className="text-xs text-muted-foreground">Total</div><div className="text-xl font-semibold tabular-nums">{rp(sum(d.parts) + sum(d.services))}</div></div>
          </CardContent>
        </Card>
      </form>

      {addingVehicle && <VehicleForm vehicle={null} options={o} onClose={() => setAddingVehicle(false)} onSaved={setNewCode} />}
    </AppLayout>
  )
}
