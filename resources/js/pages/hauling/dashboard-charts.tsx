// The Hauling Dasbor's breakdown charts (not a page): where the money went, what the routes earned, who burns above standard.
// Calm palette (user, 2026-11-26): one blue, green or red only for laba. A click opens what explains the bar.
import { Link, router } from '@inertiajs/react'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, XAxis, YAxis } from 'recharts'
import { Facts } from '@/components/facts'
import { Panel } from '@/components/panel'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { jt, num, pct, rp } from '@/lib/format'

export type Money = { income: number; wages: number; fuel: number; workshop: number; other: number; leasing: number; profit: number }
export type RouteIncome = { id: number; code: string; trips: number; tonnes: number; income: number }
export type FuelTruck = { truck: string; variance: number; liters: number }

const BLUE = '#3b82f6', SOFT = '#93c5fd', INK = '#334155'
const axis = { tickLine: false, axisLine: false, fontSize: 11 } as const
const config = { v: { label: 'Jumlah', color: BLUE } } satisfies ChartConfig

const Empty = ({ children }: { children: string }) => <p className="py-16 text-center text-sm text-muted-foreground">{children}</p>

/** Pendapatan, then each cost it paid, then the laba: every bar in rupiah, so the biggest cost is the longest. */
export function MoneyFlow({ money: m, href }: { money: Money; href: string }) {
  const rows = [
    { k: 'Pendapatan', v: m.income, fill: INK }, { k: 'Upah sopir', v: m.wages, fill: SOFT }, { k: 'Solar', v: m.fuel, fill: SOFT },
    { k: 'Bengkel', v: m.workshop, fill: SOFT }, { k: 'Biaya lain', v: m.other, fill: SOFT }, { k: 'Leasing', v: m.leasing, fill: SOFT },
    { k: 'Laba', v: m.profit, fill: m.profit < 0 ? '#dc2626' : '#16a34a' },
  ]
  return (
    <Panel title="Ke mana uangnya pergi" href={href} explain="Pendapatan dikurangi tiap biaya sampai laba truk.">
      {m.income || m.profit ? (
        <ChartContainer config={config} className="h-64 w-full">
          <BarChart data={rows} layout="vertical" margin={{ right: 76 }} className="cursor-pointer" onClick={() => router.visit(href)}>
            <CartesianGrid horizontal={false} />
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="k" {...axis} width={78} />
            <ChartTooltip content={<ChartTooltipContent hideLabel formatter={(v, _n, item) => <span className="flex w-full justify-between gap-4"><span>{item.payload.k}</span><span className="tabular-nums">{rp(Number(v))}</span></span>} />} />
            <Bar dataKey="v" radius={3} barSize={18}>
              {rows.map(r => <Cell key={r.k} fill={r.fill} />)}
              <LabelList dataKey="v" position="right" fontSize={11} fill={INK} formatter={(v: unknown) => jt(Number(v))} />
            </Bar>
          </BarChart>
        </ChartContainer>
      ) : <Empty>Belum ada ritase di rentang ini.</Empty>}
    </Panel>
  )
}

/** The routes that earned most; a bar opens the route. */
export function RouteChart({ rows, href, detail }: { rows: RouteIncome[]; href: (id: number) => string; detail: string }) {
  return (
    <Panel title="Pendapatan per rute" href={detail} explain="Rute dengan pendapatan terbesar di rentang ini.">
      {rows.length ? (
        <ChartContainer config={config} className="h-64 w-full">
          <BarChart data={rows} layout="vertical" margin={{ right: 76 }} className="cursor-pointer" onClick={e => { const r = rows.find(x => x.code === e?.activeLabel); if (r) router.visit(href(r.id)) }}>
            <CartesianGrid horizontal={false} />
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="code" {...axis} width={86} />
            <ChartTooltip content={<ChartTooltipContent hideLabel formatter={(v, _n, item) => <span className="grid w-full gap-0.5"><span className="font-medium">{item.payload.code}</span><span className="flex justify-between gap-4 tabular-nums"><span>{num(item.payload.trips)} rit · {num(item.payload.tonnes, 1)} ton</span><span>{rp(Number(v))}</span></span></span>} />} />
            <Bar dataKey="income" fill={BLUE} radius={3} barSize={18}>
              <LabelList dataKey="income" position="right" fontSize={11} formatter={(v: unknown) => jt(Number(v))} />
            </Bar>
          </BarChart>
        </ChartContainer>
      ) : <Empty>Belum ada ritase di rentang ini.</Empty>}
    </Panel>
  )
}

export type TruckProfitRow = { id: number; truck: string; profit: number; income: number; trips: number }
export type TruckProfitData = { total: number; loss: number; avg: number; rows: TruckProfitRow[] }

/** Laba of each truck that ran, best first (over ten trucks: the best seven and the worst three); green above zero, red below. A bar opens the truck for the same scope. */
export function TruckProfitChart({ data, href, detail }: { data: TruckProfitData; href: (id: number) => string; detail: string }) {
  const { rows, total, loss, avg } = data
  return (
    <Panel title="Laba per truk" href={detail}
      explain={`Laba tiap truk yang jalan di rentang ini (pendapatan dikurangi upah, solar, bengkel, biaya lain dan leasing), dari yang terbesar. Bila truknya lebih dari 10, yang tampil 7 terbaik dan 3 terburuk. Klik sebuah batang untuk membuka truknya.`}>
      {rows.length ? (
        <div className="grid gap-2">
          <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <Facts text={`${total} truk jalan · rata-rata ${jt(avg)} per truk`} />
            {loss ? <span className="rounded-md bg-red-100 px-1.5 py-px font-medium text-red-700 tabular-nums">{loss} rugi</span> : <span>tidak ada yang rugi</span>}
          </span>
          <ChartContainer config={config} className="h-64 w-full">
            <BarChart data={rows} layout="vertical" margin={{ right: 64 }} className="cursor-pointer" onClick={e => { const r = rows.find(x => x.truck === e?.activeLabel); if (r) router.visit(href(r.id)) }}>
              <CartesianGrid horizontal={false} />
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="truck" {...axis} width={74} />
              <ReferenceLine x={0} stroke={INK} />
              <ChartTooltip content={<ChartTooltipContent hideLabel formatter={(v, _n, item) => <span className="grid w-full gap-0.5"><span className="font-medium">{item.payload.truck}</span><span className="flex justify-between gap-4 tabular-nums"><span>{num(item.payload.trips)} rit · {jt(item.payload.income)}</span><span>{rp(Number(v))}</span></span></span>} />} />
              <Bar dataKey="profit" radius={3} barSize={14}>
                {rows.map(r => <Cell key={r.id} fill={r.profit < 0 ? '#ef4444' : '#22c55e'} />)}
                <LabelList dataKey="profit" position="right" fontSize={11} fill={INK} formatter={(v: unknown) => jt(Number(v))} />
              </Bar>
            </BarChart>
          </ChartContainer>
        </div>
      ) : <Empty>Belum ada truk yang jalan di rentang ini.</Empty>}
    </Panel>
  )
}

/** Trucks that used more solar than the standard of their routes, with the tolerance as a line; a bar opens the truck's claims. */
export function FuelChart({ rows, tolerance, href, detail }: { rows: FuelTruck[]; tolerance: number; href: (truck: string) => string; detail: string }) {
  return (
    <Panel title="Solar di atas standar" href={detail} explain={`Selisih liter terhadap standar rute; garis = toleransi ${pct(tolerance, 0, false)}.`}>
      {rows.length ? (
        <ChartContainer config={config} className="h-64 w-full">
          <BarChart data={rows} layout="vertical" margin={{ right: 44 }} className="cursor-pointer" onClick={e => { const r = rows.find(x => x.truck === e?.activeLabel); if (r) router.visit(href(r.truck)) }}>
            <CartesianGrid horizontal={false} />
            <XAxis type="number" hide domain={[0, (max: number) => Math.max(max, tolerance * 1.4)]} />
            <YAxis type="category" dataKey="truck" {...axis} width={74} />
            <ReferenceLine x={tolerance} stroke="#dc2626" strokeDasharray="4 4" />
            <ChartTooltip content={<ChartTooltipContent hideLabel formatter={(v, _n, item) => <span className="flex w-full justify-between gap-4"><span>{item.payload.truck} · +{num(item.payload.liters)} L</span><span className="tabular-nums">{pct(Number(v), 1)}</span></span>} />} />
            <Bar dataKey="variance" radius={3} barSize={16}>
              {rows.map(r => <Cell key={r.truck} fill={r.variance > tolerance ? '#ef4444' : SOFT} />)}
              <LabelList dataKey="variance" position="right" fontSize={11} fill={INK} formatter={(v: unknown) => pct(Number(v), 0, false)} />
            </Bar>
          </BarChart>
        </ChartContainer>
      ) : <Empty>Tidak ada truk di atas standar.</Empty>}
    </Panel>
  )
}

export type DriverRow = { driver_id: number; driver: string; trips: number; tonnes: number; income: number; days: number; trucks: number }

/**
 * The drivers who hauled most in the scope (user, 2026-11-27: on this Dasbor, not the owner's Ringkasan): most finished rit first, a bar
 * against the leader, then tonnes, days worked and what they brought in. A row opens the driver for the same scope.
 */
export function DriverBoard({ drivers, query, detail }: { drivers: { total: number; avgTrips: number; top: DriverRow[] }; query: Record<string, string | undefined>; detail: string }) {
  const { top, total, avgTrips } = drivers
  const most = Math.max(1, ...top.map(r => r.trips))
  return (
    <Panel title="Sopir terproduktif" href={detail} detail={`Semua ${total}`}
      explain="Lima sopir dengan rit selesai terbanyak di rentang ini, lengkap dengan tonase, hari kerja dan pendapatan yang dibawanya. Klik satu sopir untuk melihat perhitungannya.">
      {top.length === 0 ? <Empty>Belum ada sopir yang jalan di rentang ini.</Empty> : (
        <div className="grid gap-3">
          <Facts text={`${total} sopir jalan · rata-rata ${num(avgTrips, 1)} rit per sopir`} className="text-xs text-muted-foreground" />
          <ul className="grid gap-1">
            {top.map((r, i) => {
              const [, code, name] = r.driver.match(/^\[(.+?)\]\s*(.*)$/) ?? [null, null, r.driver]
              return (
                <li key={r.driver_id}>
                  <Link href={route('hauling.drivers.show', { contact: r.driver_id, ...query })} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-muted/60">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
                    <span className="grid min-w-0 flex-1 gap-1">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm font-medium">{name}{code && <span className="ml-1.5 font-mono text-[11px] font-normal text-muted-foreground">{code}</span>}</span>
                        <span className="shrink-0 text-sm tabular-nums"><b className="font-semibold">{num(r.trips)}</b> <span className="text-xs text-muted-foreground">rit</span></span>
                      </span>
                      <span className="h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-sky-400" style={{ width: `${(r.trips / most) * 100}%` }} /></span>
                      <Facts text={`${num(r.tonnes, 0)} ton · ${r.days} hari kerja · ${jt(r.income)}`} className="text-xs text-muted-foreground" />
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </Panel>
  )
}
