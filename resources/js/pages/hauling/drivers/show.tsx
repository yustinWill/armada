import { Link, router } from '@inertiajs/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Button } from '@/components/ui/button'
import { type PeriodChoice, PeriodPicker, type ScopeValue } from '@/components/period-picker'
import { StatusPill } from '@/components/status-pill'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import AppLayout from '@/layouts/app-layout'
import { num, pct, rp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { type Col, ReportTable } from '../../owner/parts'
import { litersOver } from '../claim-variance'
import { CLAIM_LEGEND, CLAIM_STATUS } from '../fuel-claims/index'
import { TruckLink } from '../links'
import { Figures } from '../period-tools'
import { TRIP_LEGEND, TRIP_STATUS } from '../trips/index'

type Trip = { id: number; number: string; day: string; date: string; truckId: number; truck: string; routeId: number; route: string | null; status: keyof typeof TRIP_STATUS; tonnes: number; income: number; wage: number; advance: number; claimed: boolean }
type Claim = { id: number; number: string; day: string; date: string; truck: string; truckId: number; trips: number; liters: number; standard: number; variance: number; over: boolean; amount: number; status: keyof typeof CLAIM_STATUS }
type Slip = { id: number; number: string; period: string | null; wages: number; advances: number; deductions: number; net: number; paid: boolean }
type Props = {
  driver: { id: number; code: string; name: string; phone: string | null; active: boolean; label: string }
  scope: ScopeValue; periods: PeriodChoice[]
  days: { date: string; label: string; trips: number }[]
  trips: Trip[]; claims: Claim[]; slips: Slip[]
  owes: { potong: number; kantin: number }
  tolerance: string
}

/** Sopir detail (user, 2026-11-13): each number of Produktivitas Sopir with the trips, days and claims behind it. */
export default function DriverShow({ driver: d, scope, periods, days, trips, claims, slips, owes, tolerance }: Props) {
  const done = trips.filter(t => t.status === 'done')
  const sum = (f: (t: Trip) => number) => done.reduce((n, t) => n + f(t), 0)
  const tonnes = sum(t => t.tonnes), worked = days.filter(x => x.trips > 0).length
  const liters = claims.reduce((n, c) => n + c.liters, 0), standard = claims.reduce((n, c) => n + c.standard, 0)
  const trucks = new Set(done.map(t => t.truck)).size
  // the cards and Hitungan cover the whole scope; the detail below goes a month at a time (user, 2026-11-13: Semua waktu
  // is about the totals, the calendar and lists stay readable per month)
  const months = [...new Set(days.map(x => x.date.slice(0, 7)))]
  const [month, setMonth] = useState(months.at(-1) ?? '')
  const at = months.indexOf(month)
  const inMonth = <T extends { day: string }>(rows: T[]) => months.length > 1 ? rows.filter(r => r.day.startsWith(month)) : rows
  const monthDays = months.length > 1 ? days.filter(x => x.date.startsWith(month)) : days
  const most = Math.max(1, ...monthDays.map(x => x.trips))
  const lead = monthDays.length ? (new Date(`${monthDays[0].date}T00:00`).getDay() + 6) % 7 : 0 // Monday first
  const monthName = (k: string) => new Date(`${k}-01T00:00`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  const steps: [string, ReactNode, ReactNode][] = [
    ['Ritase', `${num(done.length)} surat tugas selesai (yang masih jalan dan batal tidak dihitung)`, `${num(done.length)} rit`],
    ['Ton/rit', `${num(tonnes, 1)} ton ÷ ${num(done.length)} rit`, done.length ? `${num(tonnes / done.length, 2)} ton` : '–'],
    ['Okupansi', `${num(worked)} hari jalan ÷ ${num(days.length)} hari ${scope.view === 'period' ? 'periode' : 'rentang'}`, days.length ? pct(worked / days.length, 0, false) : '–'],
    ['Upah', `jumlah upah ${num(done.length)} ritase (uang jalan ${rp(sum(t => t.advance))} sudah dibayar di depan)`, rp(sum(t => t.wage))],
    ['Solar vs standar', claims.length ? `(${num(liters)} − ${num(standard)}) L ÷ ${num(standard)} L dari ${num(claims.length)} klaim` : 'belum ada klaim', standard ? `${litersOver(liters, standard)} · ${pct((liters - standard) / standard, 1)}` : '–'],
  ]
  const tripCols: Col<Trip>[] = [
    { key: 'number', label: 'Surat tugas', cell: t => <Link href={route('hauling.trips.show', t.id)} className="font-mono text-xs text-primary hover:underline">{t.number}</Link> },
    { key: 'date', label: 'Tanggal' },
    { key: 'truck', label: 'Truk', cell: t => <TruckLink id={t.truckId} code={t.truck} /> },
    { key: 'route', label: 'Rute', cell: t => t.route ? <Link href={route('hauling.routes.show', t.routeId)} className="hover:underline">{t.route}</Link> : '–' },
    { key: 'tonnes', label: 'Ton', num: true, total: n => num(n, 1), cell: t => num(t.tonnes, 2) },
    { key: 'income', label: 'Pendapatan', num: true, total: true, cell: t => rp(t.income) },
    { key: 'wage', label: 'Upah', num: true, total: true, cell: t => rp(t.wage) },
    { key: 'claimed', label: 'Klaim solar', cell: t => t.status !== 'done' ? '–' : t.claimed ? 'sudah' : <span className="text-amber-700 dark:text-amber-300">belum</span> },
    { key: 'status', label: 'Status', legend: TRIP_LEGEND, cell: t => <StatusPill style={TRIP_STATUS[t.status]} /> },
  ]
  const claimCols: Col<Claim>[] = [
    { key: 'number', label: 'Klaim', cell: c => <Link href={route('hauling.fuel-claims.show', c.id)} className="font-mono text-xs text-primary hover:underline">{c.number}</Link> },
    { key: 'date', label: 'Tanggal' },
    { key: 'truck', label: 'Truk', cell: c => <TruckLink id={c.truckId} code={c.truck} /> },
    { key: 'trips', label: 'Ritase', num: true },
    { key: 'liters', label: 'Diklaim', num: true, total: n => `${num(n)} L`, cell: c => `${num(c.liters)} L` },
    { key: 'standard', label: 'Standar', num: true, total: n => `${num(n)} L`, cell: c => `${num(c.standard)} L` },
    { key: 'variance', label: 'Selisih', num: true, cell: c => <span className={cn('whitespace-nowrap', c.over && 'font-medium text-red-600')}>{litersOver(c.liters, c.standard)} <span className="text-xs text-muted-foreground">{pct(c.variance, 1)}</span></span> },
    { key: 'amount', label: 'Nilai', num: true, total: true, cell: c => rp(c.amount) },
    { key: 'status', label: 'Status', legend: CLAIM_LEGEND, cell: c => <StatusPill style={CLAIM_STATUS[c.status]} /> },
  ]
  const slipCols: Col<Slip>[] = [
    { key: 'number', label: 'Slip', cell: s => <Link href={route('hauling.slips.show', s.id)} className="font-mono text-xs text-primary hover:underline">{s.number}</Link> },
    { key: 'period', label: 'Periode', cell: s => s.period ?? '–' },
    { key: 'wages', label: 'Upah', num: true, cell: s => rp(s.wages) },
    { key: 'advances', label: '− Uang jalan', num: true, cell: s => rp(s.advances) },
    { key: 'deductions', label: '− Potongan', num: true, cell: s => rp(s.deductions) },
    { key: 'net', label: '= Bersih', num: true, cell: s => <b>{rp(s.net)}</b> },
    { key: 'paid', label: 'Status', cell: s => s.paid ? <Badge variant="secondary">Dibayar</Badge> : <Badge variant="outline">Belum dibayar</Badge> },
  ]
  return (
    <AppLayout title={d.name} active="Laporan" description={[d.code, d.phone, !d.active && 'nonaktif'].filter(Boolean).join(' · ')}
      actions={<PeriodPicker value={scope} periods={periods} onPick={q => router.get(location.pathname, q, { preserveScroll: true, preserveState: true })} />}>
      <Figures items={[
        { label: 'Rit', value: num(done.length), note: `${num(tonnes, 1)} ton · ${done.length ? num(tonnes / done.length, 2) : '–'} ton/rit` },
        { label: 'Pendapatan', value: rp(sum(t => t.income)), note: `${num(trucks)} truk dipakai` },
        { label: 'Upah', value: rp(sum(t => t.wage)), note: `uang jalan ${rp(sum(t => t.advance))}` },
        { label: 'Hari jalan', value: `${num(worked)} hari`, note: `okupansi ${days.length ? pct(worked / days.length, 0, false) : '–'}` },
        { label: 'Solar vs standar', value: standard ? litersOver(liters, standard) : '–', tone: claims.some(c => c.over) ? 'bad' : undefined, note: standard ? `${pct((liters - standard) / standard, 1)} · toleransi ${tolerance}` : 'belum ada klaim' },
        { label: 'Masih berutang · hari ini', value: rp(owes.potong + owes.kantin), tone: owes.potong + owes.kantin > 0 ? 'bad' : undefined, note: `potongan ${rp(owes.potong)} · kantin ${rp(owes.kantin)}` },
      ]} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Hitungan</CardTitle><CardDescription>Dari mana tiap angka di Produktivitas Sopir berasal.</CardDescription></CardHeader>
          <CardContent>
            <ol className="grid gap-2">
              {steps.map(([label, how, result], i) => (
                <li key={label} className="grid grid-cols-[1.5rem_1fr_auto] items-baseline gap-x-2 rounded-lg border p-2.5">
                  <span className="text-xs text-muted-foreground tabular-nums">{i + 1}.</span>
                  <div><div className="text-sm font-medium">{label}</div><div className="text-xs text-muted-foreground">{how}</div></div>
                  <span className="font-semibold tabular-nums">{result}</span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Hari jalan{months.length > 1 && <span className="font-normal text-muted-foreground"> · {monthName(month)}</span>}</CardTitle>
            <CardDescription>Angka = ritase selesai hari itu.{months.length > 1 ? ' Kalender, ritase dan klaim di bawah per bulan; angka di atas untuk seluruh rentang.' : ' Okupansi = hari berisi ÷ semua hari.'}</CardDescription>
            {months.length > 1 && <CardAction className="flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" aria-label="Bulan sebelumnya" disabled={at <= 0} onClick={() => setMonth(months[at - 1])}><ChevronLeft /></Button>
              <Button variant="ghost" size="icon-sm" aria-label="Bulan berikutnya" disabled={at >= months.length - 1} onClick={() => setMonth(months[at + 1])}><ChevronRight /></Button>
            </CardAction>}
          </CardHeader>
          <CardContent>
            {monthDays.length === 0 ? <p className="text-sm text-muted-foreground">Pilih periode.</p> : <>
              {months.length > 1 && <p className="mb-2 text-sm text-muted-foreground">{num(monthDays.filter(x => x.trips).length)} hari jalan di bulan ini</p>}
              <div className="mx-auto grid max-w-md grid-cols-7 gap-1.5">
                {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(w => <div key={w} className="text-center text-[11px] text-muted-foreground">{w}</div>)}
                {Array.from({ length: lead }, (_, i) => <div key={`lead-${i}`} />)}
                {monthDays.map(x => (
                  <div key={x.date} title={`${x.label}: ${x.trips} rit`}
                    className={cn('flex aspect-square flex-col items-center justify-center rounded-md border text-xs', x.trips ? 'border-sky-300 dark:border-sky-700' : 'text-muted-foreground')}
                    style={x.trips ? { backgroundColor: `color-mix(in oklch, var(--color-sky-500) ${15 + 50 * (x.trips / most)}%, transparent)` } : undefined}>
                    <span className="text-[10px] leading-none">{Number(x.date.slice(8))}</span>
                    <span className="mt-0.5 font-semibold tabular-nums">{x.trips || '·'}</span>
                  </div>
                ))}
              </div>
            </>}
          </CardContent>
        </Card>
      </div>

      <section className="grid gap-2">
        <h2 className="text-lg font-semibold">Ritase{months.length > 1 && <span className="font-normal text-muted-foreground"> · {monthName(month)}</span>}</h2>
        <ReportTable rows={inMonth(trips)} cols={tripCols} search="Cari surat tugas, truk, rute…" empty="Tidak ada ritase di rentang ini." />
      </section>
      <section className="grid gap-2">
        <h2 className="text-lg font-semibold">Klaim solar{months.length > 1 && <span className="font-normal text-muted-foreground"> · {monthName(month)}</span>}</h2>
        <ReportTable rows={inMonth(claims)} cols={claimCols} search="Cari klaim, truk…" empty="Tidak ada klaim di rentang ini." />
      </section>
      <section className="grid gap-2">
        <h2 className="text-lg font-semibold">Slip sopir</h2>
        <p className="-mt-1 text-sm text-muted-foreground">Slip periode yang tercakup rentang ini.</p>
        <ReportTable rows={slips} cols={slipCols} search="Cari slip, periode…" empty="Tidak ada slip di rentang ini." />
      </section>
    </AppLayout>
  )
}
