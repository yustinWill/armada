import { router } from '@inertiajs/react'
import { ChevronDown, ClipboardList, Fuel, Gauge, Pencil, Receipt } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useCan } from '@/lib/can'
import { num, rp } from '@/lib/format'
import { cn } from '@/lib/utils'

export type TruckSpecProps = {
  id: number; code: string; plate: string | null; model: string | null; partner: string | null; own: boolean; active: boolean
  inService: string | null; age: string | null; tankLiters: number | null; leasing: number; leasingLeft: number; dp: number; dpLeft: number
}

/** A dump truck from the side (our own amber, a partner's slate): a picture for the spec card, not the real model. */
function TruckArt({ own, className }: { own: boolean; className?: string }) {
  const body = own ? 'fill-amber-400 dark:fill-amber-500' : 'fill-slate-400 dark:fill-slate-500'
  return (
    <svg viewBox="0 0 200 96" className={className} aria-hidden="true">
      <path d="M6 28 H116 L110 66 H12 Z" className={body} />
      <path d="M6 28 H116" className="stroke-black/25" strokeWidth="2" />
      {[30, 54, 78].map(x => <path key={x} d={`M${x} 31 V63`} className="stroke-black/15" strokeWidth="2" />)}
      <rect x="6" y="66" width="176" height="6" rx="1.5" className="fill-neutral-700 dark:fill-neutral-400" />
      <path d="M122 28 H152 L172 48 V66 H122 Z" className={body} />
      <path d="M128 34 H149 L162 47 H128 Z" className="fill-sky-100 dark:fill-sky-900" />
      <rect x="172" y="56" width="10" height="10" rx="1.5" className="fill-neutral-700 dark:fill-neutral-400" />
      {[34, 60, 154].map(x => (
        <g key={x}>
          <circle cx={x} cy="78" r="12" className="fill-neutral-800 dark:fill-neutral-300" />
          <circle cx={x} cy="78" r="4.5" className="fill-neutral-400 dark:fill-neutral-600" />
        </g>
      ))}
    </svg>
  )
}

/** The number plate as it looks on the truck: black on yellow, a commercial vehicle's plate. */
export function Plate({ children }: { children: ReactNode }) {
  return <span className="inline-block rounded-[5px] border-2 border-neutral-900 bg-yellow-300 px-2.5 py-0.5 font-mono text-base font-bold tracking-widest whitespace-nowrap text-neutral-900 uppercase">{children}</span>
}

/** Spec card of Truk detail (user, 2026-11-13: the plate, model and ownership deserve more than a grey line). */
export function TruckSpec({ t }: { t: TruckSpecProps }) {
  const facts: [string, ReactNode][] = [
    ['Tipe', t.model ?? '–'],
    t.own ? ['Kepemilikan', 'Milik sendiri'] : ['Pemilik (mitra)', t.partner],
    ['Beroperasi', t.inService ? <>sejak {t.inService}{t.age && <span className="whitespace-nowrap text-muted-foreground"> · {t.age}</span>}</> : '–'],
    ['Tangki', t.tankLiters ? `${num(t.tankLiters)} L` : '–'],
    ...(t.leasing > 0 || t.leasingLeft > 0 ? [['Leasing', <><span className="whitespace-nowrap">{rp(t.leasing)}</span>/periode<div className="text-xs font-normal text-muted-foreground">sisa {rp(t.leasingLeft)}</div></>] as [string, ReactNode]] : []),
    ...(t.dp > 0 || t.dpLeft > 0 ? [['DP', <><span className="whitespace-nowrap">{rp(t.dp)}</span>/periode<div className="text-xs font-normal text-muted-foreground">sisa {rp(t.dpLeft)}</div></>] as [string, ReactNode]] : []),
  ]
  return (
    <Card className="flex-row flex-wrap items-center gap-x-8 gap-y-4 px-5 py-4">
      <div className="flex items-center gap-4">
        <TruckArt own={t.own} className={cn('h-16 w-auto shrink-0', !t.active && 'opacity-40 grayscale')} />
        <div className="grid justify-items-start gap-1.5">
          {t.plate ? <Plate>{t.plate}</Plate> : <span className="text-sm text-muted-foreground">tanpa no. polisi</span>}
          {!t.active && <Badge variant="secondary">Nonaktif</Badge>}
        </div>
      </div>
      <dl className="grid flex-1 grid-cols-2 gap-x-8 gap-y-2 text-sm sm:grid-cols-3 xl:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

/** Tindakan: start the usual entries for this truck, on their own pages with the truck filled in (lib/intent). */
export function TruckActions({ t, onTankCheck }: { t: TruckSpecProps; onTankCheck: () => void }) {
  const can = useCan()
  const start = (name: string) => () => router.visit(route(name, { baru: 1, truck: t.id }))
  const entries = can('entry') && t.active
  if (!entries && !can('approve') && !can('masters')) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" />}>Tindakan <ChevronDown /></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        {entries && (
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={start('hauling.trips.index')}><ClipboardList /> Buat surat tugas</DropdownMenuItem>
            <DropdownMenuItem onClick={start('hauling.fuel-claims.index')}><Fuel /> Klaim solar baru</DropdownMenuItem>
            <DropdownMenuItem onClick={start('hauling.expenses.index')}><Receipt /> Catat biaya lain</DropdownMenuItem>
          </DropdownMenuGroup>
        )}
        {entries && (can('approve') || can('masters')) && <DropdownMenuSeparator />}
        {can('approve') && <DropdownMenuItem onClick={onTankCheck}><Gauge /> Catat cek tangki</DropdownMenuItem>}
        {can('masters') && <DropdownMenuItem onClick={() => router.visit(route('hauling.trucks.index', { q: t.code, ubah: t.id }))}><Pencil /> Ubah data truk</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
