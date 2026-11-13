import { router } from '@inertiajs/react'
import { ChevronDown, ClipboardList, Fuel, Gauge, Pencil, Receipt } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useCan } from '@/lib/can'
import { num, rp } from '@/lib/format'

export type TruckSpecProps = {
  id: number; code: string; plate: string | null; model: string | null; partner: string | null; own: boolean; active: boolean
  inService: string | null; age: string | null; tankLiters: number | null; leasing: number; leasingLeft: number; dp: number; dpLeft: number
}

/** The number plate as it looks on the truck: black on yellow, a commercial vehicle's plate. */
export function Plate({ children }: { children: ReactNode }) {
  return <span className="inline-block rounded-[5px] border-2 border-neutral-900 bg-yellow-300 px-2.5 py-0.5 font-mono text-base font-bold tracking-widest whitespace-nowrap text-neutral-900 uppercase">{children}</span>
}

/** Spec card of Truk detail (user, 2026-11-13: the plate, model and ownership deserve more than a grey line; no picture, one row). */
export function TruckSpec({ t, now }: { t: TruckSpecProps; now?: ReactNode }) {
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
      <div className="grid justify-items-start gap-1.5">
        {t.plate ? <Plate>{t.plate}</Plate> : <span className="text-sm text-muted-foreground">tanpa no. polisi</span>}
        {!t.active && <Badge variant="secondary">Nonaktif</Badge>}
      </div>
      {/* one row on a wide screen, a column per fact however many there are (leasing and DP only when set) */}
      <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {/* what the truck is doing now (Status Truk), apart from the period figures below the card */}
      {now && <div className="flex basis-full flex-wrap items-center gap-x-3 gap-y-1 border-t pt-3">{now}</div>}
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
