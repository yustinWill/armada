import { Link } from '@inertiajs/react'
import { Printer } from 'lucide-react'
import type { ReactNode } from 'react'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import AppLayout from '@/layouts/app-layout'
import { num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Figures } from '../period-tools'
import { TRIP_STATUS } from './index'

type Doc = { id: number; number: string; href: string } | null
type Trip = {
  id: number; number: string; date: string; status: keyof typeof TRIP_STATUS
  truck: { id: number; code: string; plate: string | null; owner: string }; driver: string; customer: string; doNumber: string | null
  route: string; km: number; standard: number
  pitKg: number | null; destinationKg: number | null; billedKg: number | null; basis: string; shrink: number | null; shrinkTolerance: number; shrinkOver: boolean
  rate: number; income: number; wage: number; advance: number
  claim: Doc; slip: Doc; invoice: Doc
}

/** Label | value rows of a card. */
const Rows = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-2 text-sm">
    {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="text-right tabular-nums sm:text-left">{v}</dd></div>)}
  </dl>
)
const doc = (d: Doc, none: string) => (d ? <Link href={d.href} className="font-medium text-primary hover:underline">{d.number}</Link> : <span className="text-muted-foreground">{none}</span>)

/** One surat tugas (user, 2026-11-03): the trip, its weights and money, and the documents it ended up on. */
export default function TripShow({ trip: t }: { trip: Trip }) {
  const kg = (v: number | null) => (v === null ? '–' : `${num(v)} kg`)
  return (
    <AppLayout title={`Surat tugas ${t.number}`} active="Harian"
      description={<>{t.date} · truk <Link href={route('hauling.trucks.show', t.truck.id)} className="text-primary hover:underline">{t.truck.code}</Link> · {t.driver}</>}
      actions={<>
        <StatusPill style={TRIP_STATUS[t.status]} />
        <Button variant="outline" render={<a href={route('hauling.trips.print', t.id)} target="_blank" rel="noreferrer" />}><Printer /> Cetak</Button>
      </>}>
      <Figures items={[
        { label: 'Ton ditagih', value: t.billedKg === null ? '–' : num(t.billedKg / 1000, 2), note: t.basis },
        { label: 'Pendapatan', value: rp(t.income), note: t.billedKg === null ? 'belum ditimbang' : `${num(t.billedKg / 1000, 2)} ton × ${num(t.km)} km × ${rp(t.rate)}/ton-km` },
        { label: 'Upah sopir', value: rp(t.wage), note: `uang jalan ${rp(t.advance)}, sisa ${rp(t.wage - t.advance)} di slip` },
        { label: 'Standar solar', value: `${num(t.standard)} L`, note: t.claim ? `diklaim di ${t.claim.number}` : 'belum masuk klaim solar' },
      ]} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Perjalanan</CardTitle></CardHeader>
          <CardContent><Rows rows={[
            ['Rute', t.route], ['Jarak', `${num(t.km)} km`], ['Pelanggan', t.customer], ['No. DO', t.doNumber ?? '–'],
            ['Truk', <>{t.truck.code} <span className="text-muted-foreground">· {t.truck.plate ?? '–'} · {t.truck.owner}</span></>], ['Sopir', t.driver],
          ]} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Timbangan</CardTitle></CardHeader>
          <CardContent><Rows rows={[
            ['Pit', kg(t.pitKg)], ['Tujuan', kg(t.destinationKg)],
            ['Susut', t.shrink === null ? '–' : <span className={cn(t.shrinkOver && 'font-medium text-red-600')}>{pct(t.shrink, 2, false)} <span className="text-muted-foreground">(toleransi {pct(t.shrinkTolerance, 2, false)})</span></span>],
            ['Ditagih', <>{kg(t.billedKg)} <span className="text-muted-foreground">· {t.basis.toLowerCase()}</span></>],
          ]} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Dokumen terkait</CardTitle></CardHeader>
          <CardContent><Rows rows={[
            ['Klaim solar', doc(t.claim, 'belum diklaim')], ['Slip sopir', doc(t.slip, 'belum masuk slip')], ['Tagihan', doc(t.invoice, 'belum ditagih')],
          ]} /></CardContent>
        </Card>
      </div>
    </AppLayout>
  )
}
