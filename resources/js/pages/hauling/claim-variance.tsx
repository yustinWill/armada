import { Link } from '@inertiajs/react'
import { CircleCheck, CircleDot, Clock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { InfoTip } from '@/components/info-tip'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { num, pct, when as fmtWhen } from '@/lib/format'
import { cn } from '@/lib/utils'

export type Explain = {
  id: number; number: string; status: string; truck: string; driver: string; date: string; variance: number; tolerance: number; over: boolean; toleranceLabel: string
  trips: { id: number; number: string; date: string; route: string; km: number; standard: number }[]
  steps: [string, string, string][]
  tank: { capacity: number | null; level: number }
  slip: { id: number; number: string } | null
  timeline: [string, string | null, string | null][]
}

/** Litres claimed above (+) or below (−) the routes' standard, the Selisih people read first (user, 2026-11-13). */
export const litersOver = (liters: number, standard: number) => {
  const d = Math.round(liters - standard)
  return `${d > 0 ? '+' : d < 0 ? '−' : '±'}${num(Math.abs(d))} L`
}

/**
 * A fuel claim's Selisih badge: hover for the one-line sum, click for the whole calculation (trips, each step,
 * the tolerance and the excess) and the claim's timeline (entered, decided, deducted on which slip).
 */
export function ClaimVariance({ claimId, variance, over, liters, standard, trips }: {
  claimId: number; variance: number; over: boolean; liters: number; standard: number; trips: number
}) {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<Explain | null>(null)
  useEffect(() => {
    if (open && !data) {
      fetch(route('hauling.fuel-claims.show', claimId), { headers: { Accept: 'application/json' } }).then(r => r.json()).then(setData)
    }
  }, [open])

  return <>
    <Tooltip>
      <TooltipTrigger render={<button type="button" onClick={() => setOpen(true)} className="cursor-pointer" />}>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <Badge variant={over ? 'destructive' : 'secondary'} className="tabular-nums underline decoration-dotted underline-offset-2">{litersOver(liters, standard)}</Badge>
          <span className={cn('text-xs tabular-nums', over ? 'text-destructive' : 'text-muted-foreground')}>{pct(variance)}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>Diklaim {num(liters)} L vs standar {num(standard)} L ({trips} ritase) → {litersOver(liters, standard)}, {pct(variance, 1)}. Klik untuk rinciannya.</TooltipContent>
    </Tooltip>
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Selisih klaim {data?.number ?? ''}</SheetTitle>
          <SheetDescription>{data ? `${data.truck} · ${data.driver} · ${data.date}` : 'Memuat…'}</SheetDescription>
        </SheetHeader>
        {data && <div className="px-4 pb-6"><ClaimExplain data={data} /><Link href={route('hauling.fuel-claims.show', data.id)} className="mt-4 inline-block text-sm text-primary hover:underline">Buka halaman klaim →</Link></div>}
      </SheetContent>
    </Sheet>
  </>
}

/** The claim's trips, the calculation, the truck's tank estimate and the timeline: the side panel and the claim page. */
export function ClaimExplain({ data: d }: { data: Explain }) {
  return (
    <div className="grid gap-6">
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold">Ritase yang diklaim</h3>
        {/* a list, not a table: the side panel is too narrow for four columns (it scrolled sideways) */}
        <ul className="divide-y rounded-lg border text-sm">
          {d.trips.map(t => (
            <li key={t.id} className="grid grid-cols-[1fr_auto] gap-x-3 px-3 py-2">
              <span><Link href={route('hauling.trips.show', t.id)} className="font-mono text-xs text-primary hover:underline">{t.number}</Link> <span className="text-muted-foreground">· {t.date}</span></span>
              <span className="row-span-2 self-center font-medium tabular-nums">{num(t.standard)} L</span>
              <span className="text-xs text-muted-foreground">{t.route}</span>
            </li>
          ))}
          <li className="grid grid-cols-[1fr_auto] gap-x-3 bg-muted/40 px-3 py-2 font-medium"><span>Standar {d.trips.length} ritase</span><span className="tabular-nums">{num(d.trips.reduce((n, t) => n + t.standard, 0))} L</span></li>
        </ul>
      </section>
      <section className="grid gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">Perhitungan
          <InfoTip>Standar tiap ritase diambil dari rute saat surat tugasnya terbit. Di atas batas toleransi ({d.toleranceLabel}), klaim bisa disetujui seluruhnya atau kelebihannya dipotong dari slip sopir.</InfoTip>
        </h3>
        <ol className="grid gap-2">
          {d.steps.map(([label, formula, result], i) => (
            <li key={label} className="grid grid-cols-[1.5rem_1fr_auto] items-baseline gap-x-2 rounded-lg border p-2.5">
              <span className="text-xs text-muted-foreground tabular-nums">{i + 1}.</span>
              <div><div className="text-sm font-medium">{label}</div><div className="text-xs text-muted-foreground">{formula}</div></div>
              <span className={label === 'Selisih' && d.over ? 'font-semibold text-red-600 tabular-nums' : 'font-semibold tabular-nums'}>{result}</span>
            </li>
          ))}
        </ol>
      </section>
      <section className="grid gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">Estimasi solar di tangki truk
          <InfoTip>Estimasi = semua solar yang diisi truk ini (klaim dan Tiba) − standar semua ritasenya, sampai hari itu. Lihat jalannya di halaman truk.</InfoTip>
        </h3>
        <p className="rounded-lg border p-2.5 text-sm">
          Akhir hari {d.date}: <b className={cn('tabular-nums', d.tank.capacity !== null && d.tank.level > d.tank.capacity && 'text-red-600')}>{num(d.tank.level)} L</b>
          {d.tank.capacity !== null && <> dari kapasitas {num(d.tank.capacity)} L</>}.{' '}
          {d.tank.capacity === null ? <span className="text-muted-foreground">Kapasitas tangki truk belum diisi.</span>
            : d.tank.level > d.tank.capacity ? <span className="font-medium text-red-600">Melebihi kapasitas {num(d.tank.level - d.tank.capacity)} L: setidaknya sebanyak itu terpakai di atas standar.</span>
            : <span className="text-emerald-700 dark:text-emerald-400">Masih muat di tangki: selisih klaim ini bisa jadi isi ulang sisa yang terpakai sebelumnya, bukan boros.</span>}
        </p>
      </section>
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold">Riwayat</h3>
        <ol className="grid gap-3 border-l pl-4">
          {d.timeline.map(([what, when, who], i) => (
            <li key={i} className="relative">
              <span className="absolute top-0.5 -left-[1.4rem] bg-background">
                {when ? (i === d.timeline.length - 1 ? <CircleCheck className="size-4 text-emerald-600" /> : <CircleDot className="size-4 text-muted-foreground" />) : <Clock className="size-4 text-amber-600" />}
              </span>
              <div className="text-sm font-medium">{what}</div>
              <div className="text-xs text-muted-foreground">{[when && fmtWhen(when), who].filter(Boolean).join(' · ') || 'belum'}</div>
            </li>
          ))}
        </ol>
        {d.slip && <Link href={route('hauling.slips.show', d.slip.id)} className="text-sm text-primary hover:underline">Buka slip {d.slip.number} →</Link>}
      </section>
    </div>
  )
}
