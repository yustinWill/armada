// Closing November (close.spec): what the owner does at each period's end, and what every document it makes must say,
// worked out from the three companies' ledgers alone.
import { CUSTOMERS, DRIVERS, MECHANICS, PARTNER, PERIODS, STAFF, TRUCKS } from './shared'
import { CLAIMS, claimFigures, expectedH2, TRIPS, tripFigures } from './h2'
import { expectedW2 } from './w2'
import { GOODS, PELUNASAN, SALES } from './k2'

type P = 'P1' | 'P2'
const P_ALL: P[] = ['P1', 'P2']
const end = (p: P) => PERIODS[p].to
const inP = (date: string, p: P) => date >= PERIODS[p].from && date <= PERIODS[p].to
const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0)
const r2 = (x: number) => Math.round(x * 100) / 100

/** Invoice payments (Tagihan → Catat pembayaran): P1's first customer pays in full, the second half; P2 stays open. */
export const INVOICE_PAYMENTS: { period: P; customer: string; date: string; part: 'all' | 'half' }[] = [
  { period: 'P1', customer: CUSTOMERS[0].code, date: '2026-11-25', part: 'all' },
  { period: 'P1', customer: CUSTOMERS[1].code, date: '2026-11-28', part: 'half' },
]

/** Lock date set on every new company's Periode page once both periods are closed. */
export const LOCK_UNTIL = PERIODS.P1.to

// ---- the potong rows a pay run nets ---------------------------------------------------------------------------------
type Owed = { contact: string; date: string; amount: number; from: string }

/** K2's kredit notes left open after the pelunasan (Kantin\Debts: open kredit, paid_at null). */
const saleTotal = (s: (typeof SALES)[number]) => sum(s.lines, l => l.qty * GOODS.find(g => g.code === l.code)!.sell)
export const KANTIN_OPEN: Owed[] = SALES
  .filter(s => s.payment === 'credit' && !(s.buyer === PELUNASAN.buyer && s.date <= PELUNASAN.date))
  .map(s => ({ contact: s.buyer!, date: s.date, amount: saleTotal(s), from: 'K2' }))

function potongRows(): Owed[] {
  const h2 = expectedH2(), w2 = expectedW2()
  return [
    { contact: h2.potong.driver, date: h2.potong.date, amount: h2.potong.amount, from: 'H2' }, // FuelClaim Potong
    ...w2.potong.map(p => ({ contact: p.contact, date: p.date, amount: p.amount, from: 'W2' })), // W2 jobs paid potong
  ]
}

// ---- expected documents ---------------------------------------------------------------------------------------------
export function expectedClose() {
  const h2 = expectedH2(), w2 = expectedW2()
  const bills = (truck: string, p: P) => sum(w2.haulingBills.filter(b => b.truck === truck && inP(b.date, p)), b => b.amount)

  // Slip::generate: per driver with finished trips; nets every open potong dated up to the period's end, plus the kantin
  // kredit of the people ticked (all of them here), which Debts::include turns into potong rows first. Beyond the pay it carries.
  const pending = [...potongRows(), ...KANTIN_OPEN]
  const settled = new Set<Owed>()
  const slips = {} as Record<P, Record<string, { trips: number; wages: number; advances: number; deductions: number; net: number }>>
  for (const p of P_ALL) {
    slips[p] = {}
    for (const d of DRIVERS) {
      const trips = TRIPS.filter(t => t.driver === d.code && inP(t.date, p))
      if (!trips.length) continue
      const wages = sum(trips, t => tripFigures(t).wage), advances = sum(trips, t => tripFigures(t).advance)
      const open = pending.filter(o => o.contact === d.code && o.date <= end(p) && !settled.has(o))
      open.forEach(o => settled.add(o))
      const owed = r2(sum(open, o => o.amount))
      const carry = Math.max(0, owed - (wages - advances))
      if (carry > 0) pending.push({ contact: d.code, date: end(p), amount: carry, from: 'H2' })
      slips[p][d.code] = { trips: trips.length, wages, advances, deductions: owed - carry, net: wages - advances - owed + carry }
    }
  }

  // Settlement::generate: the partner's trucks' profit (TruckProfit, now with W2's bills), last period's loss carried, no DP or potong
  const partnerTrucks = TRUCKS.filter(t => t.partner === PARTNER.code).map(t => t.code)
  const settlements = {} as Record<P, { profit: number; carried: number; dp: number; deductions: number; net: number }>
  for (const p of P_ALL) {
    const profit = sum(partnerTrucks, t => h2[p].trucks[t].profit - bills(t, p))
    const carried = p === 'P2' && settlements.P1.net < 0 ? settlements.P1.net : 0
    settlements[p] = { profit, carried, dp: 0, deductions: 0, net: profit + carried }
  }

  // Invoice::generate: one per customer per period, the sum of its finished trips' income, due 30 days after the period's end
  const invoices = {} as Record<P, Record<string, { amount: number; paid: number; balance: number }>>
  for (const p of P_ALL) {
    invoices[p] = {}
    for (const c of CUSTOMERS) {
      const amount = r2(sum(TRIPS.filter(t => t.customer === c.code && inP(t.date, p)), t => tripFigures(t).income))
      if (!amount) continue
      const pay = INVOICE_PAYMENTS.find(x => x.period === p && x.customer === c.code)
      const paid = !pay ? 0 : pay.part === 'all' ? amount : Math.round(amount / 2)
      invoices[p][c.code] = { amount, paid, balance: r2(amount - paid) }
    }
  }

  // Commissions::post: each mechanic's share of the period's service fees (no potong on mechanics here)
  const commissions = Object.fromEntries(P_ALL.map(p => [p, Object.fromEntries(MECHANICS.map(m => [m.code, w2[p].byMechanic[m.code] ?? 0]))])) as Record<P, Record<string, number>>

  // Payroll::post in the month's last period (P2): base pay − their open potong, with their kantin kredit ticked
  const payroll = Object.fromEntries(STAFF.map(s => {
    const owed = r2(sum(KANTIN_OPEN.filter(o => o.contact === s.code && o.date <= end('P2')), o => o.amount))
    return [s.code, { company: s.company, base: s.basePay, deductions: owed, net: s.basePay - owed }]
  })) as Record<string, { company: string; base: number; deductions: number; net: number }>

  return { slips, settlements, invoices, commissions, payroll, potongRows: potongRows(), kantinOpen: KANTIN_OPEN }
}

/** The fuel claim decided Potong, for the slip's breakdown. */
export const POTONG_CLAIM = CLAIMS.map(c => ({ c, f: claimFigures(c) })).find(x => x.c.decision === 'potong')!
