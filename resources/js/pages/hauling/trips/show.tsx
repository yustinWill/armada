import { Link, router } from '@inertiajs/react'
import { FileText, Pencil, Printer, Scale, Trash2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Confirm } from '@/components/confirm'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { num, pct, rp, stamp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Figures } from '../period-tools'
import { TRIP_STATUS, WeighForm } from './index'
import { CustomerLink, DriverLink, RouteLink } from '../links'

type Doc = { id: number; number: string; href: string } | null
type File = { id: number; name: string; image: boolean; size: number; url: string; by: string | null; at: string }
type Side = { by: string | null; at: string | null; files: File[] }
type Trip = {
  id: number; number: string; date: string; status: keyof typeof TRIP_STATUS
  truck: { id: number; code: string; plate: string | null; owner: string }; driverId: number; routeId: number; customerId: number; driver: string; customer: string; doNumber: string | null
  route: string; km: number; standard: number
  pitKg: number | null; destinationKg: number | null; billedKg: number | null; basis: string; shrink: number | null; shrinkTolerance: number; shrinkOver: boolean
  rate: number; income: number; wage: number; advance: number
  portLiters: number | null; portFuelAmount: number | null; departed: Side; arrived: Side | null; correctable: boolean; lark: boolean
  claim: Doc; slip: Doc; invoice: Doc
}

/** A side's photos and PDFs: thumbnails that open the file. */
function Files({ files, onRemove }: { files: File[]; onRemove?: (f: File) => void }) {
  if (!files.length) return <p className="text-sm text-muted-foreground">Tanpa lampiran.</p>
  return (
    <div className="flex flex-wrap gap-2">
      {files.map(f => (
        <div key={f.id} className="group relative">
          <a href={f.url} target="_blank" rel="noreferrer" title={`${f.name} · ${f.by ?? ''} ${stamp(f.at)}`}
            className="flex size-24 items-center justify-center overflow-hidden rounded-lg border bg-muted/40 hover:ring-2 hover:ring-ring/50">
            {f.image ? <img src={f.url} alt={f.name} className="size-full object-cover" loading="lazy" />
              : <span className="grid justify-items-center gap-1 px-1 text-center text-xs"><FileText className="size-6 text-muted-foreground" /><span className="line-clamp-2">{f.name}</span></span>}
          </a>
          {onRemove && <button type="button" aria-label={`Hapus ${f.name}`} onClick={() => onRemove(f)}
            className="absolute -top-2 -right-2 rounded-full border bg-background p-1 text-destructive shadow sm:hidden sm:group-hover:block sm:group-focus-within:block"><Trash2 className="size-3.5" /></button>}
        </div>
      ))}
    </div>
  )
}

/** Label | value rows of a card. */
const Rows = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
    {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="text-right tabular-nums sm:text-left">{v}</dd></div>)}
  </dl>
)
const LARK = 'Riwayat dari Lark, diimpor saat go-live; satu timbangan untuk tambang dan tujuan.'
const doc = (d: Doc, none: string) => (d ? <Link href={d.href} className="font-medium text-primary hover:underline">{d.number}</Link> : <span className="text-muted-foreground">{none}</span>)

/** One surat tugas (user, 2026-11-03): the trip, its weights and money, and the documents it ended up on. */
export default function TripShow({ trip: t, portPrice }: { trip: Trip; portPrice: number }) {
  const can = useCan()
  const [arriving, setArriving] = useState(false)
  const [removing, setRemoving] = useState<File | null>(null)
  const kg = (v: number | null) => (v === null ? '–' : `${num(v)} kg`)
  const who = (s: Side) => [s.by, s.at && stamp(s.at)].filter(Boolean).join(' · ') || '–'
  const remove = can('approve') ? setRemoving : undefined

  return (
    <AppLayout title={`Surat tugas ${t.number}`} active="Harian"
      facts={[
        ['Tanggal', t.date],
        ['Truk', <><Link href={route('hauling.trucks.show', t.truck.id)} className="text-primary hover:underline">{t.truck.code}</Link> <span className="text-sm font-normal text-muted-foreground">{t.truck.plate ?? ''} · {t.truck.owner}</span></>],
        ['Sopir', <DriverLink id={t.driverId} name={t.driver} />],
        ['Rute', <><RouteLink id={t.routeId} code={t.route.split(' · ').pop()!} /> <span className="text-sm font-normal text-muted-foreground">{num(t.km)} km</span></>],
        ['Pelanggan', <CustomerLink id={t.customerId} name={t.customer} />],
        ['No. DO', t.doNumber ?? '–'],
      ]}
      actions={<>
        <StatusPill style={TRIP_STATUS[t.status]} />
        {t.status === 'open' && can('entry') && <Button onClick={() => setArriving(true)}><Scale /> Catat tiba</Button>}
        <Button variant="outline" render={<a href={route('hauling.trips.print', t.id)} target="_blank" rel="noreferrer" />}><Printer /> Cetak</Button>
      </>}>
      <Figures items={[
        { label: 'Ton ditagih', value: t.billedKg === null ? '–' : num(t.billedKg / 1000, 2), note: t.basis },
        { label: 'Pendapatan', value: rp(t.income), note: t.billedKg === null ? 'belum ditimbang' : `${num(t.billedKg / 1000, 2)} ton × ${num(t.km)} km × ${rp(t.rate)}/ton-km` },
        { label: 'Upah sopir', value: rp(t.wage), note: t.lark ? 'dibayar di Lark' : `uang jalan ${rp(t.advance)}, sisa ${rp(t.wage - t.advance)} di slip` },
        { label: 'Solar', value: t.portLiters === null ? '–' : `${num(t.portLiters)} L`, note: `standar rute ${num(t.standard)} L${t.portLiters !== null ? ` · nota ${rp(t.portFuelAmount)}` : ''}` },
      ]} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Berangkat</CardTitle><CardDescription>{t.lark ? LARK : <>Dicatat di pit · {who(t.departed)}</>}</CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            <Rows rows={[['Netto tambang', kg(t.pitKg)], ['Uang jalan', rp(t.advance)]]} />
            <Files files={t.departed.files} onRemove={remove} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Tiba</CardTitle>
            <CardDescription>{t.lark ? LARK : t.arrived ? `Dicatat di pelabuhan · ${who(t.arrived)}` : 'Belum tiba: admin pelabuhan mencatat netto tujuan dan solar.'}</CardDescription>
            {t.correctable && can('approve') && <CardAction><Button variant="ghost" size="sm" onClick={() => setArriving(true)}><Pencil /> Koreksi</Button></CardAction>}
          </CardHeader>
          <CardContent className="grid gap-4">
            <Rows rows={[
              ['Netto tujuan', kg(t.destinationKg)],
              ['Susut', t.shrink === null ? '–' : <span className={cn(t.shrinkOver && 'font-medium text-red-600')}>{pct(t.shrink, 2, false)} <span className="text-muted-foreground">(toleransi {pct(t.shrinkTolerance, 2, false)})</span></span>],
              ['Ditagih', <>{kg(t.billedKg)} <span className="text-muted-foreground">· {t.basis.toLowerCase()}</span></>],
              ['Solar pelabuhan', t.portLiters === null ? '–' : <>{num(t.portLiters)} L <span className="text-muted-foreground">· nota {rp(t.portFuelAmount)}</span></>],
            ]} />
            {t.arrived && <Files files={t.arrived.files} onRemove={remove} />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Dokumen terkait</CardTitle></CardHeader>
          <CardContent><Rows rows={[
            ['Klaim solar', doc(t.claim, 'belum diklaim')], ['Slip sopir', doc(t.slip, t.lark ? 'dibayar di Lark' : 'belum masuk slip')], ['Tagihan', doc(t.invoice, t.lark ? 'tidak ditagih lewat armada' : 'belum ditagih')],
          ]} /></CardContent>
        </Card>
      </div>
      {arriving && <WeighForm portPrice={portPrice} onClose={() => setArriving(false)}
        trip={{ id: t.id, number: t.number, truck: t.truck.code, driver: t.driver, route: t.route, pitKg: t.pitKg, shrinkTolerance: t.shrinkTolerance, destinationKg: t.destinationKg, portLiters: t.portLiters, portFuelAmount: t.portFuelAmount }} />}
      <Confirm open={!!removing} destructive confirmLabel="Hapus" title={`Hapus ${removing?.name}?`} description="File lampiran dihapus dari surat tugas ini." onCancel={() => setRemoving(null)}
        onConfirm={() => router.delete(route('shared.attachments.destroy', { attachment: removing!.id }), { preserveScroll: true, onSuccess: () => setRemoving(null) })} />
    </AppLayout>
  )
}
