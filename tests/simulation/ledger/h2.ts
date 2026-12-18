// H2 Borneo Hauling's November, as plain data the spec types in, and expectedH2(): what H2's own pages must show for it,
// worked out from these inputs alone (each rule cites the code it copies). Nothing here is random: every figure comes from
// the date and the truck's index, so a rerun makes the same month.
import { CUSTOMERS, DRIVERS, NOVEMBER, PARTNER, PERIODS, STAFF, TRUCKS, weekday } from './shared'

// ---- masters -----------------------------------------------------------------------------------------------------
/** Pengaturan Hauling (MasterController::saveSettings): the fuel prices are 0 on a new company, so they are needed. */
export const SETTINGS = { advancePct: 20, toleranceFuelPct: 10, toleranceFuelLiters: 0, portPrice: 6_800, wstaPrice: 6_200 }

export const PLACES = [
  { code: 'PIT-1', name: 'Pit Muara Jawa', kind: 'Pit tambang' },
  { code: 'PIT-2', name: 'Pit Loa Kulu', kind: 'Pit tambang' },
  { code: 'PRT-1', name: 'Pelabuhan Palaran', kind: 'Pelabuhan' },
] as const

/** `wages`: a wage per truck on this route (Wage); a truck not listed earns `defaultWage` (Route::wageFor). */
export const ROUTES = [
  { code: 'RTE-1', from: 'PIT-1', to: 'PRT-1', km: 60, standardLiters: 72, defaultWage: 280_000,
    wages: { 'KT 8101 BR': 300_000, 'KT 8102 BR': 290_000, 'KT 8103 BR': 310_000, 'KT 8104 BR': 330_000 } as Record<string, number> },
  { code: 'RTE-2', from: 'PIT-2', to: 'PRT-1', km: 85, standardLiters: 102, defaultWage: 380_000,
    wages: { 'KT 8101 BR': 400_000, 'KT 8103 BR': 420_000 } as Record<string, number> },
]

/** Tarif from 1 Nov (Rate): Rp per ton-km, weight basis (Rate::BASES) and shrink tolerance in %. */
export const RATES = [
  { customer: 'BC-01', from: '2026-11-01', rate: 750, basis: 'destination' as const, basisLabel: 'Timbangan tujuan', tolerancePct: 0.5 },
  { customer: 'BC-02', from: '2026-11-01', rate: 780, basis: 'pit' as const, basisLabel: 'Timbangan tambang', tolerancePct: 1 },
]

/** H2's staff on Gaji Karyawan: set up only (the close step runs payroll). */
export const PAYROLL = STAFF.filter(s => s.company === 'H2').map(s => ({ code: s.code, name: s.name, basePay: s.basePay, position: s.code === 'BK-01' ? 'Admin' : 'Staf lapangan' }))

// ---- trips -------------------------------------------------------------------------------------------------------
export type TripEntry = {
  key: string; date: string; truck: string; driver: string; route: string; customer: string; doNumber: string
  pitKg: number | null; destinationKg: number | null; cancelled: boolean
}

const nameOf = { driver: (code: string) => DRIVERS.find(d => d.code === code)!.name, customer: (code: string) => CUSTOMERS.find(c => c.code === code)!.name }
export { nameOf }

/** Monday-based week of November (2 Nov is a Monday): 0 = 2–7, 1 = 9–14, 2 = 16–21, 3 = 23–28, 4 = 30. */
export const weekOf = (date: string) => Math.floor((Date.parse(`${date}T00:00:00Z`) - Date.parse('2026-11-02T00:00:00Z')) / 864e5 / 7)

/** A truck stays at the workshop or idle on these days: it runs no trip. */
const OFF: Record<string, string[]> = {
  'KT 8101 BR': ['2026-11-25', '2026-11-26'],
  'KT 8102 BR': ['2026-11-18'],
  'KT 8103 BR': ['2026-11-09', '2026-11-10', '2026-11-11'],
}
/** The one trip that loses more than its customer's tolerance (BC-01: 0.5%) in the scale: 2.5%. */
const OVER_SHRINK = '2026-11-12|KT 8102 BR|0'
/** Surat tugas the owner cancels (Batal) the same day: no weights, so nothing is billed. */
const CANCELLED = [{ date: '2026-11-06', truck: 'KT 8101 BR' }, { date: '2026-11-17', truck: 'KT 8104 BR' }, { date: '2026-11-24', truck: 'KT 8102 BR' }]

/** A truck has one driver a week (rotating), so a claim for its week belongs to one driver. */
const driverOf = (ti: number, date: string) => DRIVERS[(ti + weekOf(date)) % DRIVERS.length].code

function make(date: string, ti: number, n: number): TripEntry {
  const truck = TRUCKS[ti].code
  const d = Number(date.slice(8))
  const key = `${date}|${truck}|${n}`
  const h = d * 7 + ti * 3 + n
  const over = key === OVER_SHRINK
  const pitKg = over ? 30_000 : 28_000 + ((d * 5 + ti * 3 + n * 2) % 9) * 400
  const shrinkKg = over ? 750 : ((d + ti + n) % 4) * 30 // 0–90 kg: under 0.5% of 28 t
  return {
    key, date, truck, driver: driverOf(ti, date), route: over || h % 5 < 3 ? 'RTE-1' : 'RTE-2', customer: over || h % 7 < 4 ? 'BC-01' : 'BC-02',
    doNumber: `DO-${String(d).padStart(2, '0')}${ti + 1}${n + 1}`, pitKg, destinationKg: pitKg - shrinkKg, cancelled: false,
  }
}

/** Every finished trip: each truck one a working day (not Sunday, not its off days), and a second on some days. */
export const TRIPS: TripEntry[] = NOVEMBER.filter(d => weekday(d) !== 0).flatMap(date =>
  TRUCKS.flatMap((t, ti) => (OFF[t.code] ?? []).includes(date) ? [] : Array.from({ length: 1 + ((Number(date.slice(8)) + 2 * ti) % 9 === 0 ? 1 : 0) }, (_, n) => make(date, ti, n))))

export const CANCELLED_TRIPS: TripEntry[] = CANCELLED.map(c => {
  const ti = TRUCKS.findIndex(t => t.code === c.truck)
  return { ...make(c.date, ti, 9), pitKg: null, destinationKg: null, cancelled: true }
})

// ---- the figures of one trip (Trip::snapshot, Trip::booted, Trip::billedKg) -------------------------------------------
export function tripFigures(t: TripEntry) {
  const route = ROUTES.find(r => r.code === t.route)!
  const rate = RATES.find(r => r.customer === t.customer)!
  const wage = route.wages[t.truck] ?? route.defaultWage // Route::wageFor
  const billedKg = rate.basis === 'pit' ? t.pitKg! : rate.basis === 'lowest' ? Math.min(t.pitKg!, t.destinationKg!) : t.destinationKg! // Trip::billedKg
  return {
    wage, billedKg, standardLiters: route.standardLiters,
    income: Math.round(route.km * rate.rate * billedKg / 1000 * 100) / 100, // Trip::booted: km × Rp/ton-km × billed tonnes
    advance: wage * SETTINGS.advancePct / 100, // Trip::snapshot: wage × Setting::advance_pct
    shrinkPct: (t.pitKg! - t.destinationKg!) / t.pitKg!, shrinkOver: (t.pitKg! - t.destinationKg!) / t.pitKg! > rate.tolerancePct / 100, // Trip::isShrinkOver
  }
}

// ---- fuel claims -------------------------------------------------------------------------------------------------
export type ClaimEntry = {
  key: string; date: string; truck: string; driver: string; trips: string[]; portLiters: number; wstaLiters: number
  /** potong / setujui: the owner decides these two one by one; bulk: "Setujui N dalam toleransi" */
  decision: 'potong' | 'setujui' | 'bulk'
}
const POTONG = { ti: 1, week: 1, factor: 1.32 } // KT 8102 BR, 9–14 Nov: 32% over, beyond the 10% tolerance
const SETUJUI = { ti: 3, week: 2, factor: 1.2 } // KT 8104 BR (the partner's), 16–21 Nov: 20% over, approved anyway
const FACTORS = [0.96, 1, 1.04, 0.98, 1.06, 0.94]

/** One claim per truck per week, on the week's last working day, for every trip of that truck that week. */
export const CLAIMS: ClaimEntry[] = TRUCKS.flatMap((t, ti) => [0, 1, 2, 3, 4].flatMap(week => {
  const trips = TRIPS.filter(x => x.truck === t.code && weekOf(x.date) === week)
  if (!trips.length) return []
  const date = trips.map(x => x.date).sort().at(-1)!
  const standard = trips.reduce((s, x) => s + tripFigures(x).standardLiters, 0)
  const special = [POTONG, SETUJUI].find(s => s.ti === ti && s.week === week)
  const total = Math.round(standard * (special?.factor ?? FACTORS[(ti * 2 + week) % FACTORS.length]))
  const wsta = Math.round(total * 0.3)
  return [{
    key: `${date}|${t.code}`, date, truck: t.code, driver: trips[0].driver, trips: trips.map(x => x.key), portLiters: total - wsta, wstaLiters: wsta,
    decision: special === POTONG ? 'potong' as const : special === SETUJUI ? 'setujui' as const : 'bulk' as const,
  }]
}))

/** FuelClaim::saving: amount = port litres × port price + wsta litres × wsta price. */
export const claimAmount = (c: ClaimEntry) => c.portLiters * SETTINGS.portPrice + c.wstaLiters * SETTINGS.wstaPrice

/** FuelClaim::syncTrips, allowedLiters, isOver, excessAmount (Setting::fuelAllowance = max(standard × %, litres × trips)). */
export function claimFigures(c: ClaimEntry) {
  const trips = c.trips.map(k => TRIPS.find(t => t.key === k)!)
  const standard = trips.reduce((s, t) => s + tripFigures(t).standardLiters, 0)
  const liters = c.portLiters + c.wstaLiters
  const allowed = standard + Math.max(standard * SETTINGS.toleranceFuelPct / 100, SETTINGS.toleranceFuelLiters * trips.length)
  const amount = claimAmount(c)
  const over = liters > allowed + 0.0001
  return { standard, liters, allowed, amount, over, excess: over ? Math.round((liters - allowed) * amount / liters * 100) / 100 : 0 }
}

// ---- Biaya Lain (Expense: kinds Expense::KINDS; all count as "other" in TruckProfit, none is a workshop bill) -----------------
export type ExpenseEntry = { date: string; truck: string; kind: 'Tol' | 'Ban di jalan' | 'Parkir' | 'Lainnya'; amount: number; note: string }
export const EXPENSES: ExpenseEntry[] = [
  { date: '2026-11-04', truck: 'KT 8101 BR', kind: 'Tol', amount: 85_000, note: 'Tol dan retribusi jembatan' },
  { date: '2026-11-11', truck: 'KT 8101 BR', kind: 'Ban di jalan', amount: 1_450_000, note: 'Ganti ban belakang kiri' },
  { date: '2026-11-19', truck: 'KT 8101 BR', kind: 'Tol', amount: 95_000, note: 'Tol dan retribusi jembatan' },
  { date: '2026-11-27', truck: 'KT 8101 BR', kind: 'Lainnya', amount: 220_000, note: 'Uang kebersihan pelabuhan' },
  { date: '2026-11-03', truck: 'KT 8102 BR', kind: 'Parkir', amount: 40_000, note: 'Parkir antrean pelabuhan' },
  { date: '2026-11-13', truck: 'KT 8102 BR', kind: 'Tol', amount: 85_000, note: 'Tol dan retribusi jembatan' },
  { date: '2026-11-20', truck: 'KT 8102 BR', kind: 'Ban di jalan', amount: 1_200_000, note: 'Tambal dan ganti ban dalam' },
  { date: '2026-11-28', truck: 'KT 8102 BR', kind: 'Lainnya', amount: 150_000, note: 'Lampu belakang' },
  { date: '2026-11-05', truck: 'KT 8103 BR', kind: 'Tol', amount: 95_000, note: 'Tol dan retribusi jembatan' },
  { date: '2026-11-12', truck: 'KT 8103 BR', kind: 'Lainnya', amount: 310_000, note: 'Selang radiator' },
  { date: '2026-11-18', truck: 'KT 8103 BR', kind: 'Ban di jalan', amount: 1_650_000, note: 'Ganti ban depan' },
  { date: '2026-11-26', truck: 'KT 8103 BR', kind: 'Parkir', amount: 40_000, note: 'Parkir antrean pelabuhan' },
  { date: '2026-11-06', truck: 'KT 8104 BR', kind: 'Tol', amount: 85_000, note: 'Tol dan retribusi jembatan' },
  { date: '2026-11-14', truck: 'KT 8104 BR', kind: 'Ban di jalan', amount: 1_300_000, note: 'Ganti ban belakang kanan' },
  { date: '2026-11-21', truck: 'KT 8104 BR', kind: 'Lainnya', amount: 275_000, note: 'Perbaikan kaca spion' },
  { date: '2026-11-30', truck: 'KT 8104 BR', kind: 'Tol', amount: 95_000, note: 'Tol dan retribusi jembatan' },
]

// ---- what H2's pages must show -------------------------------------------------------------------------------------
type Span = { from: string; to: string; share: number } // share: months of leasing the span carries (Period::monthShare: 0.5 per half-month)
const inSpan = (date: string, s: Span) => date >= s.from && date <= s.to

/** TruckProfit::forRange for one span, as the pages' rows read: per truck, then totals. */
function figures(span: Span) {
  const trips = TRIPS.filter(t => inSpan(t.date, span)) // status done only: cancelled ones are not in TRIPS
  const claims = CLAIMS.filter(c => inSpan(c.date, span))
  const trucks = Object.fromEntries(TRUCKS.map(truck => {
    const mine = trips.map(t => ({ t, f: tripFigures(t) })).filter(x => x.t.truck === truck.code)
    const income = mine.reduce((s, x) => s + x.f.income, 0)
    const wages = mine.reduce((s, x) => s + x.f.wage, 0)
    const fuel = claims.filter(c => c.truck === truck.code).reduce((s, c) => s + claimAmount(c), 0)
    const other = EXPENSES.filter(e => e.truck === truck.code && inSpan(e.date, span)).reduce((s, e) => s + e.amount, 0)
    // TruckProfit: leasing_left > 0 → min(per month × share, left); no period is closed yet, so nothing is charged by Leasing::close
    const leasing = truck.leasingLeft > 0 ? Math.min(truck.leasingPerMonth * span.share, truck.leasingLeft) : truck.leasingPerMonth * span.share
    return [truck.code, {
      trips: mine.length, tonnes: mine.reduce((s, x) => s + x.f.billedKg, 0) / 1000, income, wages, fuel, other, leasing,
      profit: income - wages - fuel - other - leasing, // TruckProfit: income − wages − fuel − workshop − other − leasing
      partner: truck.partner ? PARTNER.name : null,
    }]
  }))
  const sum = (k: 'trips' | 'tonnes' | 'income' | 'wages' | 'fuel' | 'other' | 'leasing' | 'profit') => Object.values(trucks).reduce((s, r) => s + r[k], 0)

  // Productivity::byDriverIn: trips by driver; fuel = the claims (by their date and driver) against their standard
  const drivers = Object.fromEntries(DRIVERS.map(d => {
    const mine = trips.filter(t => t.driver === d.code)
    const cl = claims.filter(c => c.driver === d.code).map(claimFigures)
    const standard = cl.reduce((s, c) => s + c.standard, 0)
    return [d.code, {
      trips: mine.length, tonnes: mine.reduce((s, t) => s + tripFigures(t).billedKg, 0) / 1000, income: mine.reduce((s, t) => s + tripFigures(t).income, 0),
      wages: mine.reduce((s, t) => s + tripFigures(t).wage, 0), days: new Set(mine.map(t => t.date)).size, trucks: new Set(mine.map(t => t.truck)).size,
      fuelVariance: standard ? (cl.reduce((s, c) => s + c.liters, 0) - standard) / standard : 0,
    }]
  }))

  // Productivity::byRoute: each claim's litres spread over its trips by their standard liters
  const routes = Object.fromEntries(ROUTES.map(r => {
    const mine = trips.filter(t => t.route === r.code)
    let liters = 0, standard = 0
    for (const t of mine) {
      const c = CLAIMS.find(x => x.trips.includes(t.key))
      if (!c) continue
      const cf = claimFigures(c)
      liters += cf.liters * tripFigures(t).standardLiters / cf.standard
      standard += tripFigures(t).standardLiters
    }
    return [r.code, {
      trips: mine.length, tonnes: mine.reduce((s, t) => s + tripFigures(t).billedKg, 0) / 1000, income: mine.reduce((s, t) => s + tripFigures(t).income, 0),
      wages: mine.reduce((s, t) => s + tripFigures(t).wage, 0), trucks: new Set(mine.map(t => t.truck)).size,
      fuelVariance: standard ? (liters - standard) / standard : 0,
    }]
  }))

  return { trucks, drivers, routes, trips: sum('trips'), tonnes: sum('tonnes'), income: sum('income'), wages: sum('wages'), fuel: sum('fuel'), other: sum('other'), leasing: sum('leasing'), profit: sum('profit') }
}

export function expectedH2() {
  const P1 = figures({ from: PERIODS.P1.from, to: PERIODS.P1.to, share: 0.5 })
  const P2 = figures({ from: PERIODS.P2.from, to: PERIODS.P2.to, share: 0.5 })
  const month = figures({ from: PERIODS.P1.from, to: PERIODS.P2.to, share: 1 }) // TruckProfit::forRange: leasing once per touched period
  // TruckProfit::forPeriod($carry): a partner truck's loss in the previous period is carried into this one
  const carried = Object.fromEntries(TRUCKS.map(t => [t.code, t.partner && P1.trucks[t.code].profit < 0 ? P1.trucks[t.code].profit : 0]))
  const all = CLAIMS.map(c => ({ c, f: claimFigures(c) }))
  const potong = all.find(x => x.c.decision === 'potong')!
  const setujui = all.find(x => x.c.decision === 'setujui')!
  return {
    P1, P2, month, carried,
    // Klaim Solar: every claim is decided (none left Menunggu); the two over the tolerance by the owner, the rest in bulk
    claims: {
      count: all.length, pending: 0, approved: all.length - 1, deducted: 1, over: all.filter(x => x.f.over).length,
      amount: all.reduce((s, x) => s + x.f.amount, 0), setujuiAmount: setujui.f.amount,
    },
    // FuelClaim::deductExcess: a Deduction on the claim's driver for the liters above standard + tolerance, at the claim's average price
    potong: { driver: potong.c.driver, amount: potong.f.excess, date: potong.c.date, claim: potong.c.key },
    counts: { done: TRIPS.length, cancelled: CANCELLED_TRIPS.length },
  }
}
