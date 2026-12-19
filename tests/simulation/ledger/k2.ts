import { days, NOVEMBER, PERIODS, STAFF, SUPPLIERS, weekday } from './shared'

// K2 "Kantin Pelabuhan": everything typed in for November, as plain data, and expectedK2(): what K2's own pages must show for it,
// worked out from these inputs alone (each rule names the file it comes from). Nothing here is random.

// ---- inputs --------------------------------------------------------------------------------------------------------------------

export type Good = { code: string; name: string; unit: string; buy: number; sell: number; min: number; first: number; restock: number }
export type PurchaseEntry = { date: string; supplier: string; invoice: string; payment: 'cash' | 'credit'; dueOn?: string; lines: { code: string; qty: number; price: number }[] }
export type SaleEntry = { date: string; buyer: string | null; payment: 'cash' | 'credit'; lines: { code: string; qty: number }[] }
export type CostEntry = { date: string; kind: string; amount: number; note: string }

const GOODS_RAW: [string, string, number, number][] = [
  ['K01', 'Indomie Goreng', 2800, 3500], ['K02', 'Teh Botol Sosro 350ml', 3500, 5000], ['K03', 'Air Mineral 600ml', 2200, 3500],
  ['K04', 'Kopi Kapal Api Sachet', 1200, 2000], ['K05', 'Rokok Filter 12', 21000, 25000], ['K06', 'Biskuit Roma Kelapa', 1800, 2500],
  ['K07', 'Telur Ayam Butir', 2300, 3000], ['K08', 'Nasi Kuning Bungkus', 7000, 10000], ['K09', 'Kopi Susu Gelas', 2500, 4000],
  ['K10', 'Indomie Soto', 2700, 3500],
]
/** About ten goods with buy and sell prices; `first` is the 1 Nov purchase, `restock` each weekly one. */
export const GOODS: Good[] = GOODS_RAW.map(([code, name, buy, sell], i) => ({ code, name, unit: 'pcs', buy, sell, min: 10, first: 50 + 10 * (i % 3), restock: 15 + 5 * (i % 2) }))

export const SUPPLIER = SUPPLIERS.find(s => s.for === 'K2')!
/** Staff set up on Gaji Karyawan (no payroll run here: close does that). */
export const PAYROLL_STAFF = STAFF.filter(s => s.company === 'K2')

const r2 = (x: number) => Math.sign(x) * Math.round((Math.abs(x) + Number.EPSILON) * 100) / 100 // PHP round(), half away from zero
export const purchaseTotal = (p: PurchaseEntry) => p.lines.reduce((s, l) => s + r2(l.qty * l.price), 0)

/** 1 Nov first purchase, then a restock every Sunday (8, 22, 29 cash; 15 on credit, due 29 Nov). Prices drift a little per restock. */
export const PURCHASES: PurchaseEntry[] = ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22', '2026-11-29'].map((date, r) => ({
  date, supplier: SUPPLIER.code, invoice: `FK-BS02-${date.slice(5).replace('-', '')}`,
  payment: date === '2026-11-15' ? 'credit' : 'cash', dueOn: date === '2026-11-15' ? '2026-11-29' : undefined,
  lines: GOODS.map((g, i) => ({ code: g.code, qty: r === 0 ? g.first : g.restock, price: r === 0 ? g.buy : g.buy + (((i + r) % 4) - 1) * (g.buy >= 10000 ? 500 : 100) })),
}))

/** Part payment of the credit restock, later in the month (Hutang). */
export const CREDIT_PURCHASE = PURCHASES.find(p => p.payment === 'credit')!
export const HUTANG_PAYMENT = { date: '2026-11-26', invoice: CREDIT_PURCHASE.invoice, amount: Math.floor(purchaseTotal(CREDIT_PURCHASE) * 0.4 / 1000) * 1000, note: 'Transfer cicilan 1' }

/** One stock count with a small difference (after that day's sales). */
export const OPNAME = { date: '2026-11-21', countedBy: 'Hana Putri', deltas: { K03: -2, K09: 1 } as Record<string, number> }

/** Who may buy on credit here: H2's drivers and staff. */
export const BUYERS = ['BD-01', 'BD-02', 'BD-03', 'BD-04', 'BK-01', 'BK-04']
/** One person pays all their open kredit in cash on Siapa Berutang, late in the month; their later kredit stays open. */
export const PELUNASAN = { date: '2026-11-26', buyer: 'BD-02' }

let seed = 20261101 // a small linear congruential generator: the same sales every run
const next = (n: number) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0), (seed >>> 8) % n)

/** Every day but Sunday, 3 to 5 notes a day (99 in all), each 1 to 4 goods of 1 to 3; every fifth note (3, 8, 13 …) is kredit to the next buyer in turn. */
export const SALES: SaleEntry[] = (() => {
  const out: SaleEntry[] = []
  NOVEMBER.filter(d => weekday(d) !== 0).forEach((date, di) => {
    for (let n = 0; n < 3 + (di % 3); n++) {
      const i = out.length
      const credit = i % 5 === 3
      const want = 1 + next(4)
      const lines: SaleEntry['lines'] = []
      while (lines.length < want) {
        const code = GOODS[next(GOODS.length)].code
        if (!lines.some(l => l.code === code)) lines.push({ code, qty: 1 + next(3) })
      }
      out.push({ date, buyer: credit ? BUYERS[Math.floor(i / 5) % BUYERS.length] : null, payment: credit ? 'credit' : 'cash', lines })
    }
  })
  return out
})()

/** Biaya Operasional, once per period each (Kind names as the page lists them; there is no Gas kind, so gas is Bahan habis pakai). */
export const COSTS: CostEntry[] = [
  { date: '2026-11-03', kind: 'Sewa', amount: 1_500_000, note: 'Sewa kios P1' }, { date: '2026-11-06', kind: 'Listrik', amount: 640_000, note: 'PLN P1' },
  { date: '2026-11-10', kind: 'Bahan habis pakai', amount: 195_000, note: 'Gas elpiji 3 tabung P1' },
  { date: '2026-11-17', kind: 'Sewa', amount: 1_500_000, note: 'Sewa kios P2' }, { date: '2026-11-20', kind: 'Listrik', amount: 710_000, note: 'PLN P2' },
  { date: '2026-11-24', kind: 'Bahan habis pakai', amount: 210_000, note: 'Gas elpiji 3 tabung P2' },
]

// ---- the order things are typed in: a day's purchases, then its sales, then its stock count, pelunasan and payment ------------

export type Ev =
  | { kind: 'purchase'; date: string; p: PurchaseEntry }
  | { kind: 'sale'; date: string; s: SaleEntry }
  | { kind: 'opname'; date: string }
  | { kind: 'pelunasan'; date: string; buyer: string }
  | { kind: 'payment'; date: string; invoice: string; amount: number; note: string }

export const TIMELINE: Ev[] = days('2026-11-01', '2026-11-30').flatMap((date): Ev[] => [
  ...PURCHASES.filter(p => p.date === date).map(p => ({ kind: 'purchase', date, p }) as Ev),
  ...SALES.filter(s => s.date === date).map(s => ({ kind: 'sale', date, s }) as Ev),
  ...(OPNAME.date === date ? [{ kind: 'opname', date } as Ev] : []),
  ...(PELUNASAN.date === date ? [{ kind: 'pelunasan', date, buyer: PELUNASAN.buyer } as Ev] : []),
  ...(HUTANG_PAYMENT.date === date ? [{ kind: 'payment', ...HUTANG_PAYMENT } as Ev] : []),
])

// ---- what the pages must show ---------------------------------------------------------------------------------------------------

export type Totals = { count: number; amount: number; hpp: number; margin: number }
const blank = (): Totals => ({ count: 0, amount: 0, hpp: 0, margin: 0 })
export const periodOf = (date: string) => (date <= PERIODS.P1.to ? 'P1' : 'P2') as 'P1' | 'P2'

export function expectedK2() {
  const good = Object.fromEntries(GOODS.map(g => [g.code, g]))
  // app/Services/Stock.php: quantity and value are sums over signed movements; an out-movement costs the average (value ÷ qty, 2
  // decimals) up to its date, or the item's buy price while nothing is on hand; every movement's value is round(qty × cost, 2).
  // Everything is entered in date order, so "up to its date" is every movement so far.
  const stock = Object.fromEntries(GOODS.map(g => [g.code, { q: 0, v: 0 }]))
  const average = (code: string) => (stock[code].q > 0 ? r2(stock[code].v / stock[code].q) : good[code].buy)
  const move = (code: string, qty: number, cost: number) => { stock[code].q += qty; stock[code].v += r2(qty * cost) }

  const byDay: Record<string, Totals> = {}
  const open: { buyer: string; total: number; paid: boolean }[] = [] // app/Models/Kantin/Sale.php: kredit with paid_at null
  const paidOff: { buyer: string; amount: number; notes: number }[] = []
  const owed: Record<string, { total: number; paid: number }> = {} // app/Models/Purchase.php: credit total less its payments
  const opnameCounts: Record<string, number> = {}
  let salesTotal = 0

  for (const ev of TIMELINE) {
    if (ev.kind === 'purchase') {
      // Purchase::post: stock in at the line price, total = sum of round(qty × price, 2)
      for (const l of ev.p.lines) move(l.code, l.qty, l.price)
      if (ev.p.payment === 'credit') owed[ev.p.invoice] = { total: purchaseTotal(ev.p), paid: 0 }
    } else if (ev.kind === 'sale') {
      // Sale::post: each line costs the average of its day; line amount = round(qty × sell, 2); the note's total and hpp are the sums
      let total = 0
      let hpp = 0
      for (const l of ev.s.lines) {
        const avg = average(l.code)
        if (stock[l.code].q < l.qty) throw new Error(`ledger: ${l.code} runs out on ${ev.date}`)
        total += r2(l.qty * good[l.code].sell)
        hpp += r2(l.qty * avg)
        move(l.code, -l.qty, avg)
      }
      // app/Services/Kantin/Report.php days(): per date the notes' count, SUM(total), SUM(hpp); margin = amount − hpp
      const d = (byDay[ev.date] ??= blank())
      d.count += 1; d.amount += total; d.hpp += hpp; d.margin += total - hpp
      salesTotal += total
      if (ev.s.payment === 'credit') open.push({ buyer: ev.s.buyer!, total, paid: false })
    } else if (ev.kind === 'opname') {
      // Opname::post: system qty and average as of the count date; the difference is posted at that average
      for (const [code, delta] of Object.entries(OPNAME.deltas)) {
        opnameCounts[code] = stock[code].q + delta
        move(code, delta, average(code))
      }
    } else if (ev.kind === 'pelunasan') {
      // DebtController::pay: every open kredit note of the person gets paid_at now
      const mine = open.filter(o => o.buyer === ev.buyer && !o.paid)
      mine.forEach(o => (o.paid = true))
      paidOff.push({ buyer: ev.buyer, amount: mine.reduce((s, o) => s + o.total, 0), notes: mine.length })
    } else {
      owed[ev.invoice].paid += ev.amount
    }
  }

  const period = (key: 'P1' | 'P2') => {
    const dates = Object.keys(byDay).sort().filter(d => periodOf(d) === key)
    const t = dates.reduce((s, d) => ({ count: s.count + byDay[d].count, amount: s.amount + byDay[d].amount, hpp: s.hpp + byDay[d].hpp, margin: s.margin + byDay[d].margin }), blank())
    // app/Models/Shared/OperatingCost.php forPeriod: the period's costs, one line per kind
    const costs = COSTS.filter(c => periodOf(c.date) === key)
    const costsByKind: Record<string, number> = {}
    for (const c of costs) costsByKind[c.kind] = (costsByKind[c.kind] ?? 0) + c.amount
    const costTotal = costs.reduce((s, c) => s + c.amount, 0)
    // app/Services/Payroll.php cost(): a monthly salary belongs to the period that ends the month (15–end); posted or, until then, base pay
    const salaries = key === 'P2' ? PAYROLL_STAFF.reduce((s, x) => s + x.basePay, 0) : 0
    // app/Http/Controllers/Kantin/ProfitController.php withPay: net = margin − salaries − biaya operasional (the owner's pnl() is the same)
    return { ...t, days: dates.length, byDay: Object.fromEntries(dates.map(d => [d, byDay[d]])), costs: costTotal, costsByKind, salaries, net: t.margin - salaries - costTotal }
  }

  // app/Services/Kantin/Debts.php + Report.php owing(): open kredit per person, only those above 0
  const debts: Record<string, number> = {}
  for (const o of open.filter(o => !o.paid)) debts[o.buyer] = (debts[o.buyer] ?? 0) + o.total

  return {
    P1: period('P1'), P2: period('P2'),
    salesTotal,
    notes: SALES.length,
    debts, debtsTotal: Object.values(debts).reduce((s, x) => s + x, 0), paidOff,
    payables: { invoice: CREDIT_PURCHASE.invoice, total: owed[CREDIT_PURCHASE.invoice].total, paid: owed[CREDIT_PURCHASE.invoice].paid, left: owed[CREDIT_PURCHASE.invoice].total - owed[CREDIT_PURCHASE.invoice].paid },
    // app/Http/Controllers/Shared/ItemController.php: on hand = SUM(qty), value = SUM(value), average = value ÷ on hand
    stock: Object.fromEntries(GOODS.map(g => [g.code, { onHand: stock[g.code].q, value: stock[g.code].v, avg: stock[g.code].q > 0 ? r2(stock[g.code].v / stock[g.code].q) : g.buy }])),
    opnameCounts,
  }
}
