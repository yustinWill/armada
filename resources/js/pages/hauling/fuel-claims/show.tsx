import { Link, router } from '@inertiajs/react'
import { Check, Scissors, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Confirm } from '@/components/confirm'
import { Ref } from '@/components/ref'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import AppLayout from '@/layouts/app-layout'
import { useCan } from '@/lib/can'
import { num, pct, rp } from '@/lib/format'
import { ClaimExplain, type Explain, litersOver } from '../claim-variance'
import { Figures } from '../period-tools'
import { CLAIM_STATUS, type Twin } from './index'

type Claim = Explain & {
  status: keyof typeof CLAIM_STATUS; truckId: number; driverId: number; portLiters: number; wstaLiters: number; liters: number; standard: number; amount: number; excess: number; note: string | null; twins: Twin[]; undoable: boolean
}

/** One fuel claim (user, 2026-11-03): what was filled, against which trips, the calculation, the truck's tank and the decision. */
export default function FuelClaimShow({ claim: c }: { claim: Claim }) {
  const can = useCan()
  const [deciding, setDeciding] = useState<'approve' | 'deduct' | 'undecide' | null>(null)
  const over = c.over

  return (
    <AppLayout title={`Klaim solar ${c.number}`} active="Harian"
      facts={[
        ['Tanggal', c.date],
        ['Truk', <Ref href={route('hauling.trucks.show', c.truckId)}>{c.truck}</Ref>],
        ['Sopir', <Ref href={route('hauling.drivers.show', c.driverId)}>{c.driver}</Ref>],
        ['Ritase', `${c.trips.length} ritase`],
      ]}
      actions={<>
        <StatusPill style={CLAIM_STATUS[c.status]} />
        {can('approve') && c.status === 'pending' && <>
          <Button variant="outline" onClick={() => setDeciding('approve')}><Check /> Setujui</Button>
          {c.excess > 0 && <Button variant="outline" className="text-destructive" onClick={() => setDeciding('deduct')}><Scissors /> Potong kelebihan</Button>}
        </>}
        {can('approve') && c.undoable && <Button variant="outline" onClick={() => setDeciding('undecide')}><Undo2 /> Batal keputusan</Button>}
      </>}>
      <Figures items={[
        { label: 'Diklaim', value: `${num(c.liters)} L`, note: `${num(c.portLiters)} L pelabuhan + ${num(c.wstaLiters)} L tangki WSTA` },
        { label: 'Standar rute', value: `${num(c.standard)} L`, note: `${c.trips.length} ritase` },
        { label: 'Selisih', value: litersOver(c.liters, c.standard), tone: over ? 'bad' : undefined, note: `${pct(c.variance, 1)} · toleransi ${c.toleranceLabel}` },

        { label: 'Nilai klaim', value: rp(c.amount), note: c.note ?? undefined },
        { label: 'Kelebihan', value: rp(c.excess), tone: c.excess > 0 ? 'bad' : undefined,
          note: c.status === 'deducted' ? 'dipotong dari slip sopir' : c.excess > 0 ? 'bisa dipotong dari slip sopir' : 'di bawah batas toleransi' },
      ]} />
      {c.twins.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <b>Mungkin dobel.</b> Truk {c.truck} punya klaim lain di tanggal yang sama:{' '}
          {c.twins.map((t, i) => <span key={t.id}>{i > 0 && ', '}<Link href={route('hauling.fuel-claims.show', t.id)} className="font-medium underline">{t.number}</Link></span>)}.
          {' '}Cek apakah pengisian yang sama tercatat dua kali sebelum memutuskan.
        </div>
      )}
      <Card><CardContent><ClaimExplain data={c} /></CardContent></Card>
      <Confirm open={!!deciding} destructive={deciding === 'deduct'} confirmLabel={deciding === 'deduct' ? 'Potong' : deciding === 'undecide' ? 'Batalkan keputusan' : 'Setujui'}
        title={deciding === 'deduct' ? `Potong kelebihan ${c.number}?` : deciding === 'undecide' ? `Batalkan keputusan ${c.number}?` : `Setujui ${c.number}?`}
        description={deciding === 'undecide' ? (c.status === 'deducted' ? 'Klaim menunggu keputusan lagi, dan potongannya tidak jadi masuk slip sopir.' : 'Klaim menunggu keputusan lagi.')
          : deciding === 'deduct' ? `Kelebihan di atas standar + toleransi sebesar ${rp(c.excess)} dipotong dari slip sopir berikutnya.`
          : over ? `Klaim ini ${pct(c.variance)} dari standar. Setujui seluruhnya tanpa potongan?` : 'Klaim disetujui seluruhnya.'}
        onCancel={() => setDeciding(null)}
        onConfirm={() => router.post(route(`hauling.fuel-claims.${deciding!}`, c.id), {}, { preserveScroll: true, onSuccess: () => setDeciding(null) })} />
    </AppLayout>
  )
}
