import { CircleCheck, CircleDot, Clock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { num, pct } from '@/lib/format'
import { cn } from '@/lib/utils'

type Explain = {
  id: number; number: string; status: string; truck: string; driver: string; date: string; variance: number; tolerance: number
  trips: { id: number; number: string; date: string; route: string; km: number; standard: number }[]
  steps: [string, string, string][]
  tank: { capacity: number | null; before: number; after: number }
  timeline: [string, string | null, string | null][]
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
        <Badge variant={over ? 'destructive' : 'secondary'} className="underline decoration-dotted underline-offset-2">{pct(variance)}</Badge>
      </TooltipTrigger>
      <TooltipContent>Diklaim {num(liters)} L vs standar {num(standard)} L ({trips} ritase) → {pct(variance, 1)}. Klik untuk rinciannya.</TooltipContent>
    </Tooltip>
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Selisih klaim {data?.number ?? ''}</SheetTitle>
          <SheetDescription>{data ? `${data.truck} · ${data.driver} · ${data.date}` : 'Memuat…'}</SheetDescription>
        </SheetHeader>
        {data && <div className="grid gap-6 px-4 pb-6">
          <section className="grid gap-2">
            <h3 className="text-sm font-semibold">Ritase yang diklaim</h3>
            <Table>
              <TableHeader><TableRow><TableHead>No.</TableHead><TableHead>Tanggal</TableHead><TableHead>Rute</TableHead><TableHead className="text-right">Standar</TableHead></TableRow></TableHeader>
              <TableBody>{data.trips.map(t => (
                <TableRow key={t.id}><TableCell className="font-mono text-xs">{t.number}</TableCell><TableCell>{t.date}</TableCell>
                  <TableCell className="max-w-56 truncate">{t.route}</TableCell><TableCell className="text-right tabular-nums">{num(t.standard)} L</TableCell></TableRow>
              ))}</TableBody>
            </Table>
          </section>
          <section className="grid gap-2">
            <h3 className="text-sm font-semibold">Perhitungan</h3>
            <ol className="grid gap-2">
              {data.steps.map(([label, formula, result], i) => (
                <li key={label} className="grid grid-cols-[1.5rem_1fr_auto] items-baseline gap-x-2 rounded-lg border p-2.5">
                  <span className="text-xs text-muted-foreground tabular-nums">{i + 1}.</span>
                  <div><div className="text-sm font-medium">{label}</div><div className="text-xs text-muted-foreground">{formula}</div></div>
                  <span className={label === 'Selisih' && data.variance > data.tolerance ? 'font-semibold text-red-600 tabular-nums' : 'font-semibold tabular-nums'}>{result}</span>
                </li>
              ))}
            </ol>
            <p className="text-xs text-muted-foreground">
              Standar tiap ritase diambil dari rute saat surat tugasnya terbit. Di atas batas {num(data.tolerance * 100)}%, klaim bisa disetujui seluruhnya
              atau kelebihannya dipotong dari slip sopir.
            </p>
          </section>
          <section className="grid gap-2">
            <h3 className="text-sm font-semibold">Estimasi solar di tangki truk</h3>
            <p className="rounded-lg border p-2.5 text-sm">
              Sebelum isi <b className="tabular-nums">{num(data.tank.before)} L</b>, sesudah <b className={cn('tabular-nums', data.tank.capacity !== null && data.tank.after > data.tank.capacity && 'text-red-600')}>{num(data.tank.after)} L</b>
              {data.tank.capacity !== null && <> dari kapasitas {num(data.tank.capacity)} L</>}.{' '}
              {data.tank.capacity === null ? <span className="text-muted-foreground">Kapasitas tangki truk belum diisi.</span>
                : data.tank.after > data.tank.capacity ? <span className="font-medium text-red-600">Melebihi kapasitas {num(data.tank.after - data.tank.capacity)} L: setidaknya sebanyak itu terpakai di atas standar.</span>
                : <span className="text-emerald-700 dark:text-emerald-400">Masih muat di tangki: selisih klaim ini bisa jadi isi ulang sisa yang terpakai sebelumnya, bukan boros.</span>}
            </p>
            <p className="text-xs text-muted-foreground">Estimasi = semua liter yang diklaim truk ini − standar semua ritasenya, sampai klaim ini. Lihat jalannya di halaman truk.</p>
          </section>
          <section className="grid gap-2">
            <h3 className="text-sm font-semibold">Riwayat</h3>
            <ol className="grid gap-3 border-l pl-4">
              {data.timeline.map(([what, when, who], i) => (
                <li key={i} className="relative">
                  <span className="absolute top-0.5 -left-[1.4rem] bg-background">
                    {when ? (i === data.timeline.length - 1 ? <CircleCheck className="size-4 text-emerald-600" /> : <CircleDot className="size-4 text-muted-foreground" />) : <Clock className="size-4 text-amber-600" />}
                  </span>
                  <div className="text-sm font-medium">{what}</div>
                  <div className="text-xs text-muted-foreground">{[when, who].filter(Boolean).join(' · ') || 'belum'}</div>
                </li>
              ))}
            </ol>
          </section>
        </div>}
      </SheetContent>
    </Sheet>
  </>
}
