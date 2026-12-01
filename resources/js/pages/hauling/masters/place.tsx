import { Link } from '@inertiajs/react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { InfoTip } from '@/components/info-tip'
import AppLayout from '@/layouts/app-layout'
import { num, rp } from '@/lib/format'

type RouteRow = {
  id: number; code: string; km: number; standard_liters: number; default_wage: number
  other: { id: number; name: string; code: string }
  trips: number; tonnes: number; income: number; trips30: number; tonnes30: number; last: string | null
}
type Props = { place: { id: number; code: string; name: string; kind: 'pit' | 'port'; kindLabel: string }; routes: RouteRow[] }

/**
 * The location and every place it is linked to by a route, as a fan: a line per route, as thick as its trips of the
 * last 30 days (user, 2026-11-13: "visualize it nicely"). A pit fans out to the ports, a port fans in from the pits.
 */
function RouteMap({ place, routes }: Props) {
  const rowH = 56, W = 720, H = Math.max(2, routes.length) * rowH + 24
  const pit = place.kind === 'pit'
  const [hereX, otherX] = pit ? [120, W - 170] : [W - 120, 170]
  const hereY = H / 2
  const most = Math.max(1, ...routes.map(r => r.trips30))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Rute dari dan ke ${place.name}`}>
      {routes.map((r, i) => {
        const y = 8 + rowH * i + rowH / 2
        const mid = (hereX + otherX) / 2
        const width = r.trips30 ? 2 + 10 * (r.trips30 / most) : 1.5
        return (
          <g key={r.id}>
            <path d={`M${hereX} ${hereY} C ${mid} ${hereY}, ${mid} ${y}, ${otherX} ${y}`} fill="none" strokeLinecap="round"
              className={r.trips30 ? 'stroke-sky-500/70' : 'stroke-muted-foreground/30'} strokeWidth={width} strokeDasharray={r.trips30 ? undefined : '4 4'} />
            <text x={pit ? otherX - 16 : otherX + 16} y={y - 9} textAnchor={pit ? 'end' : 'start'} className="fill-muted-foreground text-[11px]">{num(r.km)} km · {r.trips30 ? `${num(r.trips30)} rit` : 'tidak jalan'}</text>
            <circle cx={otherX} cy={y} r="7" className={pit ? 'fill-foreground' : 'fill-amber-500'} />
            <text x={pit ? otherX + 14 : otherX - 14} y={y + 4} textAnchor={pit ? 'start' : 'end'} className="fill-foreground text-[13px] font-medium">{r.other.name}</text>
          </g>
        )
      })}
      <circle cx={hereX} cy={hereY} r="11" className={pit ? 'fill-amber-500' : 'fill-foreground'} />
      <text x={hereX} y={hereY + 30} textAnchor="middle" className="fill-foreground text-[14px] font-semibold">{place.name}</text>
    </svg>
  )
}

export default function PlaceShow({ place, routes }: Props) {
  const pit = place.kind === 'pit'
  const total = routes.reduce((t, r) => ({ trips: t.trips + r.trips, tonnes: t.tonnes + r.tonnes, income: t.income + r.income, trips30: t.trips30 + r.trips30 }), { trips: 0, tonnes: 0, income: 0, trips30: 0 })
  return (
    <AppLayout title={place.name} active="Master" description={`${place.kindLabel} · ${place.code}`}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">{pit ? 'Ke mana muatan dari pit ini dibawa' : 'Dari mana muatan ke pelabuhan ini datang'}
            <InfoTip>Satu garis per rute; makin tebal makin sering dijalani 30 hari terakhir. Garis putus-putus = tidak ada ritase.</InfoTip></CardTitle>
          <CardDescription>{num(total.trips30)} rit dalam 30 hari terakhir</CardDescription>
        </CardHeader>
        <CardContent>{routes.length ? <RouteMap place={place} routes={routes} /> : <p className="py-8 text-center text-sm text-muted-foreground">Belum ada rute {pit ? 'dari' : 'ke'} lokasi ini. Tambahkan di Rute & Upah.</p>}</CardContent>
      </Card>

      {routes.length > 0 && (
        <Card className="gap-0 overflow-hidden py-0">
          <Table>
            <TableHeader className="bg-muted/50"><TableRow>
              <TableHead className="pl-4">Rute</TableHead><TableHead>{pit ? 'Tujuan' : 'Asal'}</TableHead>
              <TableHead className="text-right">Jarak</TableHead><TableHead className="text-right">Standar solar</TableHead><TableHead className="text-right">Upah standar</TableHead>
              <TableHead className="text-right">30 hari</TableHead><TableHead className="text-right">Semua waktu</TableHead><TableHead className="text-right">Pendapatan</TableHead><TableHead className="pr-4">Terakhir</TableHead>
            </TableRow></TableHeader>
            <TableBody>{routes.map(r => (
              <TableRow key={r.id}>
                <TableCell className="pl-4 font-medium"><Link href={route('hauling.routes.show', r.id)} className="text-primary hover:underline">{r.code}</Link></TableCell>
                <TableCell><Link href={route('hauling.places.show', r.other.id)} className="hover:underline">{r.other.name}</Link></TableCell>
                <TableCell className="text-right tabular-nums">{num(r.km)} km</TableCell>
                <TableCell className="text-right tabular-nums">{num(r.standard_liters)} L</TableCell>
                <TableCell className="text-right tabular-nums">{rp(r.default_wage)}</TableCell>
                <TableCell className="text-right tabular-nums">{num(r.trips30)} rit<div className="text-xs text-muted-foreground">{num(r.tonnes30, 1)} ton</div></TableCell>
                <TableCell className="text-right tabular-nums">{num(r.trips)} rit<div className="text-xs text-muted-foreground">{num(r.tonnes, 1)} ton</div></TableCell>
                <TableCell className="text-right tabular-nums">{rp(r.income)}</TableCell>
                <TableCell className="pr-4 text-muted-foreground">{r.last ?? '–'}</TableCell>
              </TableRow>
            ))}</TableBody>
            <TableFooter><TableRow>
              <TableCell className="pl-4" colSpan={5}>{routes.length} rute</TableCell>
              <TableCell className="text-right tabular-nums">{num(total.trips30)} rit</TableCell><TableCell className="text-right tabular-nums">{num(total.trips)} rit</TableCell>
              <TableCell className="text-right tabular-nums">{rp(total.income)}</TableCell><TableCell className="pr-4" />
            </TableRow></TableFooter>
          </Table>
        </Card>
      )}
    </AppLayout>
  )
}
