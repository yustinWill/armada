// W2 "Bengkel Borneo": November's entries as plain data (the spec loops over them) and expectedW2(), what W2's own pages must
// show for Nov periode 1 and 2, worked out from these entries alone. Nothing here is random.

import { PERIODS, STAFF } from './shared'

export const SHARE = 0.6 // app/Models/Workshop/WorkOrder.php MECHANIC_SHARE: the mechanic's part of each service fee

// ---- masters ------------------------------------------------------------------------------------------------------
/** Parts. `pack` = the "Satuan beli": stock and the sell price stay per `unit`, a purchase line of the part is counted in packs. */
export type Part = { code: string; name: string; unit: string; buy: number; sell: number; min: number; pack?: { unit: string; size: number } }
export const PARTS: Part[] = [
  { code: 'BP-01', name: 'Oli Mesin Rimula 15W-40', unit: 'liter', buy: 50_000, sell: 65_000, min: 10, pack: { unit: 'jerigen', size: 5 } },
  { code: 'BP-02', name: 'Filter Oli', unit: 'pcs', buy: 40_000, sell: 60_000, min: 5 },
  { code: 'BP-03', name: 'Filter Solar', unit: 'pcs', buy: 55_000, sell: 80_000, min: 4 },
  { code: 'BP-04', name: 'Kampas Rem Set', unit: 'set', buy: 350_000, sell: 450_000, min: 2 },
  { code: 'BP-05', name: 'Aki 100Ah', unit: 'pcs', buy: 1_200_000, sell: 1_500_000, min: 1 },
  { code: 'BP-06', name: 'Ban Dalam', unit: 'pcs', buy: 250_000, sell: 330_000, min: 3 },
  { code: 'BP-07', name: 'V-Belt', unit: 'pcs', buy: 120_000, sell: 175_000, min: 2 },
  { code: 'BP-08', name: 'Gemuk Chassis', unit: 'kg', buy: 30_000, sell: 50_000, min: 5, pack: { unit: 'pail', size: 15 } },
]

/** Services (Barang & Stok, kind Jasa): the fee is what a job is charged, 60% of it is the mechanics'. */
export const SERVICES = [
  { code: 'BJ-01', name: 'Servis Ganti Oli', fee: 100_000 },
  { code: 'BJ-02', name: 'Servis Rem', fee: 250_000 },
  { code: 'BJ-03', name: 'Servis Kelistrikan', fee: 200_000 },
  { code: 'BJ-04', name: 'Las dan Bubut', fee: 300_000 },
] as const

/** Customers made here (codes start BW-): owners of the outside vehicles. */
export const OWNERS = [
  { code: 'BW-01', name: 'CV Karya Transport Samarinda' },
  { code: 'BW-02', name: 'UD Harapan Logistik' },
  { code: 'BW-03', name: 'Budi Hartono (kendaraan pribadi)' },
] as const

export const VEHICLES = [
  { code: 'KT 1201 AB', owner: 'BW-01' },
  { code: 'DA 7788 CD', owner: 'BW-02' },
  { code: 'KT 5530 EF', owner: 'BW-03' },
] as const

export const MECHANIC_PHONES: Record<string, string> = { 'BMK-01': '081250001001', 'BMK-02': '081250001002' }

/** Gaji Karyawan: BK-03's base pay is STAFF's. Set up only; the close step runs payroll. */
export const STAFF_W2 = { ...STAFF.find(s => s.code === 'BK-03')!, position: 'Administrasi bengkel' }

// ---- purchases ----------------------------------------------------------------------------------------------------
/** A line of a part with a `pack` is counted in packs and priced per pack (price ÷ size is its cost per unit). */
export type PurchaseEntry = { id: string; date: string; payment: 'cash' | 'credit'; due?: string; invoice: string; lines: { item: string; qty: number; price: number }[] }
export const PURCHASES: PurchaseEntry[] = [
  { id: 'PB1', date: '2026-11-01', payment: 'cash', invoice: 'TSS-2611-001', lines: [
    { item: 'BP-01', qty: 12, price: 250_000 }, { item: 'BP-02', qty: 20, price: 40_000 }, { item: 'BP-03', qty: 10, price: 55_000 },
    { item: 'BP-04', qty: 6, price: 350_000 }, { item: 'BP-05', qty: 3, price: 1_200_000 }, { item: 'BP-06', qty: 12, price: 250_000 },
    { item: 'BP-07', qty: 8, price: 120_000 }, { item: 'BP-08', qty: 3, price: 450_000 },
  ] },
  { id: 'PB2', date: '2026-11-10', payment: 'cash', invoice: 'TSS-2611-014', lines: [
    { item: 'BP-01', qty: 4, price: 260_000 }, { item: 'BP-02', qty: 20, price: 42_000 }, { item: 'BP-04', qty: 4, price: 360_000 }, { item: 'BP-05', qty: 2, price: 1_250_000 },
  ] },
  { id: 'PB3', date: '2026-11-20', payment: 'credit', due: '2026-12-20', invoice: 'TSS-2611-027', lines: [
    { item: 'BP-01', qty: 4, price: 270_000 }, { item: 'BP-03', qty: 10, price: 56_000 }, { item: 'BP-05', qty: 3, price: 1_300_000 },
    { item: 'BP-06', qty: 10, price: 255_000 }, { item: 'BP-07', qty: 10, price: 125_000 },
  ] },
]
export const SUPPLIER = 'BS-01'
/** Hutang: the credit purchase is paid in part in late November. */
export const PURCHASE_PAYMENTS = [{ purchase: 'PB3', date: '2026-11-28', amount: 4_000_000, note: 'Cicilan 1 via transfer' }]

/** Stok Opname mid-month: each count is the system quantity (as of the date) plus `diff`, a small difference. */
export const OPNAME = { id: 'OP1', date: '2026-11-15', countedBy: 'Gita Lestari', counts: [{ item: 'BP-02', diff: -1 }, { item: 'BP-04', diff: 0 }, { item: 'BP-06', diff: -1 }, { item: 'BP-08', diff: 1 }] }

// ---- work orders --------------------------------------------------------------------------------------------------
export type WorkOrderEntry = {
  id: string; vehicle: string; in: string; out: string; payment: 'cash' | 'credit' | 'potong'; billTo?: string; complaint: string
  parts: { item: string; qty: number; price?: number }[]
  services: { item: string; mechanics: string[]; qty?: number; price?: number }[]
}
const wo = (id: string, vehicle: string, day: string, payment: WorkOrderEntry['payment'], complaint: string, parts: [string, number][], services: [string, string[]][], extra: Partial<WorkOrderEntry> = {}): WorkOrderEntry => ({
  id, vehicle, in: `2026-11-${day}T08:00`, out: `2026-11-${day}T15:30`, payment, complaint,
  parts: parts.map(([item, qty]) => ({ item, qty })), services: services.map(([item, mechanics]) => ({ item, mechanics })), ...extra,
})
const A = ['BMK-01'], B = ['BMK-02'], AB = ['BMK-01', 'BMK-02']
export const WORK_ORDERS: WorkOrderEntry[] = [
  // internal: H2's trucks (credit by default, billed to Hauling as the truck's Bengkel cost)
  wo('W01', 'KT 8101 BR', '03', 'credit', 'Servis berkala 10.000 km', [['BP-01', 15], ['BP-02', 1]], [['BJ-01', A]]),
  wo('W02', 'KT 8102 BR', '05', 'credit', 'Rem blong', [['BP-04', 1]], [['BJ-02', B]]),
  wo('W03', 'KT 8103 BR', '07', 'credit', 'Ganti oli dan filter', [['BP-03', 1], ['BP-02', 1], ['BP-01', 20]], [['BJ-01', AB]]),
  wo('W04', 'KT 8104 BR', '10', 'credit', 'Aki soak (truk mitra)', [['BP-05', 1]], [['BJ-03', A]], { in: '2026-11-09T16:00' }),
  wo('W05', 'KT 8101 BR', '12', 'credit', 'Ban dalam bocor', [['BP-06', 2]], [['BJ-02', B]]),
  wo('W06', 'KT 8102 BR', '17', 'credit', 'Kipas bunyi', [['BP-07', 2]], [['BJ-03', B]]),
  wo('W07', 'KT 8103 BR', '20', 'credit', 'Servis berkala', [['BP-01', 10], ['BP-02', 1]], [['BJ-01', A]]),
  wo('W08', 'KT 8104 BR', '24', 'credit', 'Rem dan ban (truk mitra)', [['BP-04', 1], ['BP-06', 2]], [['BJ-02', AB]], { in: '2026-11-23T09:00' }),
  wo('W09', 'KT 8101 BR', '26', 'credit', 'Aki dan filter solar', [['BP-05', 1], ['BP-03', 1]], [['BJ-03', B]]),
  wo('W10', 'KT 8103 BR', '28', 'credit', 'Gemuk chassis, las bracket', [['BP-08', 3]], [['BJ-04', A], ['BJ-01', B]]),
  // outside vehicles
  wo('X1', 'KT 1201 AB', '02', 'cash', 'Ganti oli', [['BP-02', 1], ['BP-01', 8]], [['BJ-01', A]]),
  wo('X2', 'DA 7788 CD', '04', 'cash', 'Ban dalam bocor', [['BP-06', 1]], [['BJ-02', B]]),
  wo('X3', 'KT 1201 AB', '06', 'credit', 'Rem tidak pakem', [['BP-04', 1], ['BP-02', 1]], [['BJ-02', A]]),
  wo('X4', 'DA 7788 CD', '08', 'credit', 'Aki dan dinamo', [['BP-05', 1]], [['BJ-03', AB]]),
  wo('X5', 'KT 5530 EF', '09', 'potong', 'Servis pribadi sopir', [['BP-03', 1]], [['BJ-01', B]], { billTo: 'BD-02' }),
  wo('X6', 'KT 5530 EF', '11', 'cash', 'Gemuk dan las', [['BP-08', 2]], [['BJ-04', A]]),
  wo('X7', 'KT 1201 AB', '13', 'credit', 'V-belt dan oli', [['BP-07', 1], ['BP-01', 10]], [['BJ-01', B]]),
  wo('X8', 'DA 7788 CD', '14', 'cash', 'Ban dalam dua', [['BP-06', 2]], [['BJ-04', B]]),
  wo('X9', 'KT 5530 EF', '15', 'credit', 'Servis berkala', [['BP-02', 2], ['BP-01', 12]], [['BJ-01', A]]),
  wo('X10', 'KT 1201 AB', '18', 'cash', 'Ganti aki', [['BP-05', 1]], [['BJ-03', B]]),
  wo('X11', 'DA 7788 CD', '19', 'credit', 'Rem', [['BP-04', 1]], [['BJ-02', A]]),
  wo('X12', 'KT 5530 EF', '21', 'potong', 'Ban dan kipas, servis pribadi sopir', [['BP-06', 1], ['BP-07', 1]], [['BJ-03', AB]], { billTo: 'BD-02' }),
  wo('X13', 'KT 1201 AB', '23', 'cash', 'Filter solar dan oli', [['BP-03', 2], ['BP-02', 1]], [['BJ-01', A]]),
  wo('X14', 'DA 7788 CD', '27', 'cash', 'Gemuk dan v-belt', [['BP-08', 1], ['BP-07', 2]], [['BJ-04', B]]),
  wo('X15', 'KT 5530 EF', '29', 'credit', 'Ganti oli', [['BP-01', 10], ['BP-02', 1]], [['BJ-01', A]]),
]

/** Piutang: instalments (`all` = what is left). X3 is paid in full, X4 in part; the rest of the credit jobs stay open. */
export const RECEIPTS: { wo: string; date: string; amount: number | 'all'; note: string }[] = [
  { wo: 'X3', date: '2026-11-20', amount: 'all', note: 'Lunas tunai' },
  { wo: 'X4', date: '2026-11-25', amount: 1_000_000, note: 'Cicilan 1' },
]

/** Biaya Operasional: listrik and sewa, once per period. */
export const COSTS = [
  { date: '2026-11-01', kind: 'Sewa', code: 'rent', amount: 3_000_000, note: 'Sewa bengkel November P1' },
  { date: '2026-11-05', kind: 'Listrik', code: 'electricity', amount: 1_250_000, note: 'PLN Oktober' },
  { date: '2026-11-15', kind: 'Sewa', code: 'rent', amount: 3_000_000, note: 'Sewa bengkel November P2' },
  { date: '2026-11-20', kind: 'Listrik', code: 'electricity', amount: 1_350_000, note: 'PLN pertengahan November' },
] as const

// ---- the order things are typed in -----------------------------------------------------------------------------------
export type Event = { kind: 'purchase'; date: string; purchase: PurchaseEntry } | { kind: 'wo'; date: string; wo: WorkOrderEntry } | { kind: 'opname'; date: string }
const ORDER = { purchase: 0, wo: 1, opname: 2 }

/**
 * Purchases, work orders and the opname by date, a day's purchases first and its opname last. A work order's parts leave at the average
 * of what is posted up to its date at the time it is saved, so the spec types them in this order and expectedW2 replays it.
 */
export function events(): Event[] {
  const all: Event[] = [
    ...PURCHASES.map(p => ({ kind: 'purchase' as const, date: p.date, purchase: p })),
    ...WORK_ORDERS.map(w => ({ kind: 'wo' as const, date: w.out.slice(0, 10), wo: w })),
    { kind: 'opname', date: OPNAME.date },
  ]
  return all.map((e, i) => ({ e, i })).sort((a, b) => a.e.date.localeCompare(b.e.date) || ORDER[a.e.kind] - ORDER[b.e.kind] || a.i - b.i).map(x => x.e)
}

// ---- what the pages must show -----------------------------------------------------------------------------------------
export type PeriodFigures = {
  orders: number; sales: number; parts: number; services: number; hpp: number; margin: number; commission: number
  byMechanic: Record<string, number>; toHauling: number; partSales: number; partMargin: number | null
  costs: Record<string, number>; salary: number; net: number
}

// PHP round(x, 2): half away from zero
const r2 = (x: number) => Math.sign(x) * Math.round(Math.abs(x) * 100 + 1e-9) / 100
const part = (code: string) => PARTS.find(p => p.code === code)!
const fee = (code: string) => SERVICES.find(s => s.code === code)!.fee
const periodOf = (date: string): 'P1' | 'P2' => (date <= PERIODS.P1.to ? 'P1' : 'P2')

export type Expected = ReturnType<typeof expectedW2>

export function expectedW2() {
  type Move = { item: string; date: string; qty: number; value: number }
  const moves: Move[] = []
  const upTo = (item: string, date: string) => moves.filter(m => m.item === item && m.date <= date)
  const onHand = (item: string, date = '9999-12-31') => upTo(item, date).reduce((s, m) => s + m.qty, 0)
  // app/Services/Stock.php average(): value ÷ quantity of everything up to the date (2 decimals); the item's buy price while nothing is on hand
  const average = (item: string, date: string) => {
    const q = onHand(item, date)
    return q > 0 ? r2(upTo(item, date).reduce((s, m) => s + m.value, 0) / q) : part(item).buy
  }

  const empty = (): PeriodFigures => ({ orders: 0, sales: 0, parts: 0, services: 0, hpp: 0, margin: 0, commission: 0, byMechanic: {}, toHauling: 0, partSales: 0, partMargin: null, costs: {}, salary: 0, net: 0 })
  const periods = { P1: empty(), P2: empty() }
  const fees: Record<'P1' | 'P2', Record<string, number>> = { P1: {}, P2: {} }
  const partCost: Record<'P1' | 'P2', number> = { P1: 0, P2: 0 } // Σ qty × unit cost of the lines with a known cost
  const orders: Record<string, { total: number; date: string; vehicle: string; payment: string; billTo: string | null; internal: boolean; cost: number }> = {}
  const opname: { date: string; counts: { item: string; counted: number; system: number }[] } = { date: OPNAME.date, counts: [] }

  for (const e of events()) {
    if (e.kind === 'purchase') {
      // app/Models/Purchase.php post(): a pack line comes in as qty × pack size at price ÷ pack size
      for (const l of e.purchase.lines) {
        const size = part(l.item).pack?.size ?? 1
        moves.push({ item: l.item, date: e.date, qty: l.qty * size, value: r2(l.qty * size * (l.price / size)) })
      }
    } else if (e.kind === 'opname') {
      // app/Models/Workshop/Opname.php post(): the system quantity and average cost as of the count date
      for (const c of OPNAME.counts) {
        const system = onHand(c.item, e.date)
        const cost = average(c.item, e.date)
        opname.counts.push({ item: c.item, system, counted: system + c.diff })
        if (c.diff !== 0) moves.push({ item: c.item, date: e.date, qty: c.diff, value: r2(c.diff * cost) })
      }
    } else {
      // app/Models/Workshop/WorkOrder.php post(): parts out at the average up to the day, totals from the lines
      const w = e.wo
      const period = periodOf(e.date)
      const f = periods[period]
      let parts = 0, services = 0, cost = 0
      for (const l of w.parts) {
        const unit = average(l.item, e.date)
        moves.push({ item: l.item, date: e.date, qty: -l.qty, value: r2(-l.qty * unit) })
        const amount = r2(l.qty * (l.price ?? part(l.item).sell))
        parts += amount
        cost += r2(l.qty * unit)
        if (unit > 0) { f.partSales += amount; partCost[period] += l.qty * unit }
      }
      for (const l of w.services) {
        const amount = r2((l.qty ?? 1) * (l.price ?? fee(l.item)))
        services += amount
        // app/Services/Workshop/Commissions.php forPeriod(): Σ line amount × (1 ÷ mechanics) per mechanic, × MECHANIC_SHARE
        for (const m of l.mechanics) fees[period][m] = (fees[period][m] ?? 0) + amount / l.mechanics.length
      }
      const vehicle = w.vehicle
      const internal = /^KT 810\d BR$/.test(vehicle)
      orders[w.id] = { total: parts + services, date: e.date, vehicle, payment: w.payment, billTo: w.billTo ?? (internal ? null : OWNER_OF[vehicle]), internal, cost }
      // app/Http/Controllers/Workshop/DashboardController.php + app/Services/Owner/Figures.php workshop()
      f.orders++; f.parts += parts; f.services += services; f.sales += parts + services; f.hpp += cost
      // app/Services/WorkshopBilling.php: an internal job's total is billed to Hauling on its date
      if (internal) f.toHauling += parts + services
    }
  }
  if (moves.some(m => onHand(m.item, '9999-12-31') < 0)) throw new Error('ledger drives a part below zero')
  for (const code of PARTS.map(p => p.code)) for (const d of moves.filter(m => m.item === code).map(m => m.date)) if (onHand(code, d) < 0) throw new Error(`${code} below zero on ${d}`)

  for (const key of ['P1', 'P2'] as const) {
    const f = periods[key]
    f.margin = f.sales - f.hpp
    f.partMargin = f.partSales ? (f.partSales - partCost[key]) / f.partSales : null
    for (const [m, v] of Object.entries(fees[key])) f.byMechanic[m] = r2(v * SHARE)
    f.commission = Object.values(f.byMechanic).reduce((s, v) => s + v, 0)
    for (const c of COSTS) if (periodOf(c.date) === key) f.costs[`Biaya operasional · ${c.kind}`] = (f.costs[`Biaya operasional · ${c.kind}`] ?? 0) + c.amount
    // app/Services/Payroll.php cost(): base pay is estimated in the period that pays salary (15–end)
    f.salary = key === 'P2' ? STAFF_W2.basePay : 0
    f.net = f.sales - f.hpp - f.commission - Object.values(f.costs).reduce((s, v) => s + v, 0) - f.salary
  }

  // Piutang: credit jobs less receipts, per bill-to contact ('hauling' for the internal ones)
  const paid: Record<string, number> = {}
  for (const r of RECEIPTS) paid[r.wo] = (paid[r.wo] ?? 0) + (r.amount === 'all' ? orders[r.wo].total : r.amount)
  const receivables: Record<string, number> = {}
  for (const [id, o] of Object.entries(orders)) {
    if (o.payment !== 'credit') continue
    const left = o.total - (paid[id] ?? 0)
    if (left > 0.005) receivables[o.internal ? 'hauling' : o.billTo!] = (receivables[o.internal ? 'hauling' : o.billTo!] ?? 0) + left
  }

  // Hutang: credit purchases less payments, per supplier
  let payable = 0
  for (const p of PURCHASES) if (p.payment === 'credit') {
    payable += p.lines.reduce((s, l) => s + l.qty * l.price, 0) - PURCHASE_PAYMENTS.filter(x => x.purchase === p.id).reduce((s, x) => s + x.amount, 0)
  }

  const items = Object.fromEntries(PARTS.map(p => [p.code, onHand(p.code)]))
  return {
    P1: periods.P1, P2: periods.P2, orders, receivables,
    receivableTotal: Object.values(receivables).reduce((s, v) => s + v, 0),
    payables: { [SUPPLIER]: payable } as Record<string, number>,
    onHand: items,
    stockValue: moves.reduce((s, m) => s + m.value, 0),
    opname,
    // what a potong job writes: the contact owes the amount until their slip nets it (app/Models/Workshop/WorkOrder.php post())
    potong: Object.entries(orders).filter(([, o]) => o.payment === 'potong').map(([id, o]) => ({ wo: id, contact: o.billTo!, date: o.date, amount: o.total, vehicle: o.vehicle })),
    // what bills H2 (WorkshopBilling): one Bengkel expense per internal job, on its truck and date
    haulingBills: Object.entries(orders).filter(([, o]) => o.internal).map(([id, o]) => ({ wo: id, truck: o.vehicle, date: o.date, amount: o.total })),
  }
}

const OWNER_OF: Record<string, string> = Object.fromEntries(VEHICLES.map(v => [v.code, v.owner]))
