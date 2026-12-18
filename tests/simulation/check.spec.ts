import { expect, test } from '@playwright/test'
import { expectedClose } from './ledger/close'
import { expectedH2 } from './ledger/h2'
import { expectedK2 } from './ledger/k2'
import { CONTACTS, STAFF, TRUCKS } from './ledger/shared'
import { expectedW2 } from './ledger/w2'
import { props, signIn } from './lib'

// After the close: the owner's pages for November as a month, tied to the three ledgers. Each company's own pages were
// checked in its step and the documents in close; this is what only shows across companies.
const h2 = expectedH2(), w2 = expectedW2(), k2 = expectedK2(), closed = expectedClose()
const P = ['P1', 'P2'] as const
const both = (f: (p: (typeof P)[number]) => number) => f('P1') + f('P2')
const money = (actual: number | undefined, expected: number, what: string) => expect(Number(actual ?? 0), what).toBeCloseTo(expected, 0)
type Pnl = { pendapatan: [string, number][]; hpp: [string, number][]; beban: [string, number][] }
const line = (rows: [string, number][], name: string) => rows.filter(r => r[0].startsWith(name)).reduce((s, r) => s + Number(r[1]), 0)
const total = (rows: [string, number][]) => rows.reduce((s, r) => s + Number(r[1]), 0)
const ours = new Set(CONTACTS.map(c => c.code))
const codeOf = (label: string) => label.match(/^\[([^\]]+)\]/)?.[1] ?? ''

test('Laba Rugi for November as a month: each new company, and Bengkel W2 billed to H2 pairs up for elimination', async ({ page }) => {
  await signIn(page)
  const { perCompany } = await props<{ perCompany: { code: string; pnl: Pnl; sources: Record<string, [string, number][]> }[] }>(page, '/pemilik/laba-rugi?bulan=2026-11')
  const of = (code: string) => perCompany.find(c => c.code === code)!

  // H2: TruckProfit over the month, with W2's bills as its Bengkel cost; the partner's share is what the settlements paid out
  const bills = w2.haulingBills.reduce((s, b) => s + b.amount, 0)
  const H2 = of('H2').pnl
  money(line(H2.pendapatan, 'Pendapatan angkutan'), h2.month.income, 'H2 pendapatan')
  money(line(H2.hpp, 'Upah sopir'), h2.month.wages, 'H2 upah')
  money(line(H2.hpp, 'Solar'), h2.month.fuel, 'H2 solar')
  money(line(H2.hpp, 'Bengkel internal'), bills, 'H2 bengkel (from W2)')
  money(line(H2.hpp, 'Bengkel luar'), 0, 'H2 bengkel luar')
  money(line(H2.hpp, 'Biaya lain'), h2.month.other, 'H2 biaya lain')
  money(line(H2.beban, 'Leasing'), h2.month.leasing, 'H2 leasing')
  money(line(H2.beban, 'Bagian mitra'), both(p => closed.settlements[p].profit), 'H2 bagian mitra = settlement profit')
  money(line(H2.beban, 'Gaji karyawan'), STAFF.filter(s => s.company === 'H2').reduce((s, x) => s + x.basePay, 0), 'H2 gaji')
  // per truck: every truck's Bengkel line is the sum of W2's jobs on it
  const sources = of('H2').sources['Bengkel internal'] ?? []
  for (const t of TRUCKS) {
    money(sources.find(r => r[0].startsWith(`[${t.code}]`))?.[1], w2.haulingBills.filter(b => b.truck === t.code).reduce((s, b) => s + b.amount, 0), `H2 bengkel ${t.code}`)
  }

  // W2 and K2: the two periods added up
  const W2 = of('W2').pnl
  money(line(W2.pendapatan, 'Penjualan sparepart'), both(p => w2[p].parts), 'W2 sparepart')
  money(line(W2.pendapatan, 'Jasa servis'), both(p => w2[p].services), 'W2 jasa')
  money(line(W2.hpp, 'HPP sparepart'), both(p => w2[p].hpp), 'W2 HPP')
  money(line(W2.beban, 'Komisi mekanik'), both(p => closed.commissions[p]['BMK-01'] + closed.commissions[p]['BMK-02']), 'W2 komisi = posted')
  money(line(W2.beban, 'Biaya operasional'), both(p => Object.values(w2[p].costs).reduce((s, v) => s + v, 0)), 'W2 biaya operasional')
  money(line(W2.beban, 'Gaji karyawan'), closed.payroll['BK-03'].base, 'W2 gaji = posted')

  const K2 = of('K2').pnl
  money(total(K2.pendapatan), both(p => k2[p].amount), 'K2 penjualan')
  money(total(K2.hpp), both(p => k2[p].hpp), 'K2 HPP')
  money(line(K2.beban, 'Biaya operasional'), both(p => k2[p].costs), 'K2 biaya operasional')
  money(line(K2.beban, 'Gaji karyawan'), closed.payroll['BK-04'].base, 'K2 gaji = posted')

  // what W2 sold to H2 is exactly H2's Bengkel cost: the pair the Semua tab eliminates
  expect(perCompany.map(c => c.code)).toEqual(['HL', 'H2', 'WS', 'W2', 'KT', 'K2'])
  money(both(p => w2[p].toHauling), bills, 'W2 toHauling = H2 Bengkel')
})

test('after the close nothing of the new companies\' people is left owing, except what was meant to stay open', async ({ page }) => {
  await signIn(page)
  // Potongan: every row of our people was netted by a slip or the payroll
  const potongan = (await props<{ rows: { contact: string; company: string; amount: number }[] }>(page, '/pemilik/potongan')).rows
  expect(potongan.filter(r => ours.has(codeOf(r.contact))), 'open potong of the simulation\'s people').toEqual([])

  // Siapa Berutang in K2: every kredit went into a pay run
  const debts = await props<{ totals: { people: number; credit: number } }>(page, '/K2/siapa-berutang')
  money(debts.totals.credit, 0, 'K2 open kredit')

  // Piutang: H2's invoice balances, W2's open jobs (Hauling's marked intercompany), nothing at K2
  const rows = (await props<{ rows: { company: string; contact: string; open: number; ic: boolean }[] }>(page, '/pemilik/piutang')).rows
  const open = (company: string, f: (r: (typeof rows)[number]) => boolean = () => true) => rows.filter(r => r.company === company && f(r)).reduce((s, r) => s + r.open, 0)
  money(open('H2'), P.reduce((s, p) => s + Object.values(closed.invoices[p]).reduce((t, i) => t + i.balance, 0), 0), 'H2 piutang = invoice balances')
  money(open('W2'), w2.receivableTotal, 'W2 piutang')
  money(open('W2', r => r.ic), w2.receivables.hauling, 'W2 piutang to Hauling (intercompany)')
  money(open('K2'), 0, 'K2 piutang')
})

test('Riwayat Perubahan has the new companies\' entries', async ({ page }) => {
  await signIn(page)
  for (const co of ['H2', 'W2', 'K2']) {
    const { logs } = await props<{ logs: { total: number; data: { user: string; company: string }[] } }>(page, `/pemilik/riwayat?co=${co}`)
    expect(logs.total, `${co} change log`).toBeGreaterThan(50)
    expect(logs.data.every(l => l.company === co), `${co} rows are its own`).toBe(true)
  }
})
