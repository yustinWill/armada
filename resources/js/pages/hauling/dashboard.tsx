import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts'
import { Link } from '@inertiajs/react'
import { ArrowRight, Fuel } from 'lucide-react'
import AppLayout from '@/layouts/app-layout'
import { ClaimVariance } from './claim-variance'
import { type TruckRow, TruckStatusBoard } from './truck-status'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { jt, num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'

type Props = {
  period: string | null
  kpis: { trips: number; tonnes: number; trucks: number; income: number; profit: number; lossTrucks: number; fuelVariance: number; fuelLiters: number; openTrips: number; pendingClaims: number; receivable: number }
  daily: { day: number; t: number; trips: number; income: number }[]
  pendingClaims: { id: number; date: string; truck: string; driver: string; variance: number; over: boolean; amount: number; liters: number; standard: number; trips: number }[]
  claimsUrl: string
  trucks: TruckRow[]
  tolerance: number
}

function Stat({ label, value, note, tone, href }: { label: string; value: string; note?: string; tone?: 'good' | 'bad' | 'warn'; href?: string }) {
  const body = (
    <Card size="sm" className={cn('h-full', href && 'transition-colors hover:bg-muted/50')}>
      <CardHeader>
        <CardDescription className="text-xs font-medium tracking-wide uppercase">{label}</CardDescription>
        <div className="text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
        {note && <p className={cn('text-xs', { good: 'text-emerald-600', bad: 'text-red-600', warn: 'text-amber-600' }[tone ?? 'good'] ?? '', !tone && 'text-muted-foreground')}>{note}</p>}
      </CardHeader>
    </Card>
  )
  return href ? <Link href={href}>{body}</Link> : body
}

const chartConfig = {
  t: { label: 'Ton', color: '#2563eb' },
  trips: { label: 'Ritase', color: '#f59e0b' },
} satisfies ChartConfig

export default function Dashboard({ period, kpis: k, daily, pendingClaims, claimsUrl, trucks, tolerance }: Props) {
  return (
    <AppLayout title="Dasbor" description={period ? `Periode berjalan: ${period}` : 'Belum ada periode'}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Ritase" value={num(k.trips)} note={`${num(k.tonnes)} ton · ${k.trucks} truk`} />
        <Stat label="Pendapatan" value={jt(k.income)} />
        <Stat label="Laba truk" value={jt(k.profit)} note={`${k.lossTrucks} truk rugi`} tone={k.profit < 0 ? 'bad' : 'good'} />
        <Stat label="Solar vs standar" value={pct(k.fuelVariance)} note={`${num(k.fuelLiters)} L diklaim`} tone={k.fuelVariance > 0.1 ? 'bad' : 'good'} />
        <Stat label="Surat tugas berjalan" value={num(k.openTrips)} note="belum isi timbangan" tone={k.openTrips ? 'warn' : undefined} href={route('hauling.trips.index')} />
        <Stat label="Klaim solar menunggu" value={num(k.pendingClaims)} tone={k.pendingClaims ? 'warn' : undefined} />
        <Stat label="Piutang pelanggan" value={jt(k.receivable)} />
      </div>

      <TruckStatusBoard trucks={trucks} tolerance={tolerance} />

      <div className="grid gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader>
            <CardTitle>Tonase & ritase per hari</CardTitle>
            <CardDescription>
              {num(daily.reduce((s, d) => s + d.trips, 0))} ritase · {num(daily.reduce((s, d) => s + d.t, 0))} ton ·
              rata-rata {num(daily.reduce((s, d) => s + d.t, 0) / Math.max(1, daily.reduce((s, d) => s + d.trips, 0)), 1)} ton/ritase ·
              {' '}{daily.filter(d => d.trips === 0).length} hari tanpa ritase
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="h-64 w-full">
              <ComposedChart data={daily}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} />
                <YAxis yAxisId="t" tickLine={false} axisLine={false} width={36} />
                <YAxis yAxisId="trips" orientation="right" tickLine={false} axisLine={false} width={28} allowDecimals={false} />
                <ChartTooltip content={<ChartTooltipContent
                  labelFormatter={(_, p) => `Tanggal ${p?.[0]?.payload.day} · ${rp(p?.[0]?.payload.income ?? 0)}`}
                  formatter={(v, name) => <><span className="text-muted-foreground">{chartConfig[name as 'trips' | 't']?.label}</span><span className="ml-auto font-medium tabular-nums">{num(Number(v), name === 't' ? 1 : 0)}</span></>} />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar yAxisId="t" dataKey="t" fill="var(--color-t)" radius={4} />
                <Line yAxisId="trips" dataKey="trips" type="monotone" stroke="var(--color-trips)" strokeWidth={2} dot={{ r: 2.5 }} />
              </ComposedChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Fuel className="size-4" /> Klaim solar menunggu</CardTitle>
            <CardDescription>Paling jauh di atas standar lebih dulu</CardDescription>
            <CardAction><Button variant="ghost" size="sm" render={<a href={claimsUrl} />}>Semua <ArrowRight /></Button></CardAction>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader><TableRow>
                <TableHead className="pl-6">Tanggal</TableHead><TableHead>Truk</TableHead><TableHead>Sopir</TableHead>
                <TableHead>Selisih</TableHead><TableHead className="pr-6 text-right">Nilai</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {pendingClaims.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">Tidak ada klaim menunggu.</TableCell></TableRow>}
                {pendingClaims.map(c => (
                  <TableRow key={c.id}>
                    <TableCell className="pl-6">{c.date}</TableCell>
                    <TableCell className="font-medium">{c.truck}</TableCell>
                    <TableCell className="max-w-32 truncate">{c.driver}</TableCell>
                    <TableCell><ClaimVariance claimId={c.id} variance={c.variance} over={c.over} liters={c.liters} standard={c.standard} trips={c.trips} /></TableCell>
                    <TableCell className="pr-6 text-right tabular-nums">{rp(c.amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  )
}
