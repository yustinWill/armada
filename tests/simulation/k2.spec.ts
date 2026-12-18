import { expect, test, type Page } from '@playwright/test'
import { COMPANIES, PERIODS } from './ledger/shared'
import { BUYERS, COSTS, expectedK2, GOODS, HUTANG_PAYMENT, OPNAME, PAYROLL_STAFF, SUPPLIER, TIMELINE, type PurchaseEntry, type SaleEntry } from './ledger/k2'
import { choose, label, money, pick, props, signIn, submit } from './lib'

// Step: K2's November, typed in through the UI. The owner makes the masters, purchases, stock count, Hutang payments, pelunasan and
// Biaya Operasional; kasir.k2 rings every sale at the Kasir page, on the day it happened (the Kasir takes ?date=, up to today).
// At the end the pages are read as the owner and tied to expectedK2() (tests/simulation/ledger/k2.ts).
test.describe.configure({ mode: 'serial' })

const KASIR = 'kasir.k2@armada.test'
const close = (actual: number, expected: number, what: string) => expect(actual, what).toBeCloseTo(expected, 0)
const sellOf = Object.fromEntries(GOODS.map(g => [g.code, g.sell]))
const inRupiah = (text: unknown) => Number(String(text).match(/Rp ([\d.]+)/)?.[1].replace(/\./g, ''))

/** KT (the sample's Kantin) in November, as the owner's pages and its Penjualan show it: must be the same after this step. */
async function ktNovember(page: Page) {
  const sales = (await props<{ sum: number }>(page, '/KT/penjualan?from=2026-11-01&until=2026-11-30')).sum
  const period = async (code: string) => (await props<{ perCompany: { code: string; sales: number; margin: number }[] }>(page, `/pemilik?periode=${code}`)).perCompany.find(c => c.code === 'KT')!
  return { sales, P1: await period(PERIODS.P1.code), P2: await period(PERIODS.P2.code) }
}
let ktBefore: Awaited<ReturnType<typeof ktNovember>>

test('the owner adds the goods and the staff pay', async ({ page }) => {
  await signIn(page)
  ktBefore = await ktNovember(page)
  expect(ktBefore.sales, 'KT has November sales to compare').toBeGreaterThan(0)

  await page.goto('/K2/barang')
  for (const g of GOODS) {
    await page.getByRole('button', { name: 'Tambah barang' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Kode')).fill(g.code)
    await dialog.getByLabel(label('Nama')).fill(g.name)
    await dialog.getByLabel(label('Satuan')).fill(g.unit)
    await dialog.getByLabel(label('Stok minimum')).fill(money(g.min))
    await dialog.getByLabel(/^Harga beli per/).fill(money(g.buy))
    await dialog.getByLabel(/^Harga jual/).fill(money(g.sell))
    await submit(page, () => dialog.getByRole('button', { name: 'Simpan' }).click(), /ditambahkan/)
  }

  await page.goto('/K2/gaji')
  for (const s of PAYROLL_STAFF) {
    await page.getByRole('button', { name: 'Tambah karyawan' }).click()
    const dialog = page.getByRole('dialog')
    await pick(dialog, 'Karyawan', s.code)
    await dialog.getByLabel(label('Gaji pokok (Rp)')).fill(money(s.basePay))
    await submit(page, () => dialog.getByRole('button', { name: 'Simpan' }).click(), /masuk daftar gaji/)
  }
})

// ---- the owner's side of the timeline ----------------------------------------------------------------------------------------------

async function buy(page: Page, p: PurchaseEntry) {
  await page.goto('/K2/pembelian/baru')
  await page.getByLabel(label('Tanggal')).fill(p.date)
  await page.getByPlaceholder('Cari pemasok…').click()
  await page.getByPlaceholder('Cari pemasok…').fill(SUPPLIER.code)
  await page.getByRole('option', { name: SUPPLIER.code }).first().click()
  await page.getByLabel(label('No. faktur pemasok')).fill(p.invoice)
  if (p.payment === 'credit') {
    await choose(page, 'Pembayaran', 'Kredit')
    await page.getByLabel(label('Jatuh tempo')).fill(p.dueOn!)
  }
  for (const [i, l] of p.lines.entries()) {
    if (i > 0) await page.getByRole('button', { name: 'Tambah barang' }).click()
    const item = page.getByPlaceholder('Cari barang…').nth(i)
    await item.click()
    await item.fill(`[${l.code}]`)
    await page.getByRole('option', { name: `[${l.code}]` }).first().click()
    await page.getByRole('spinbutton').nth(2 * i).fill(money(l.qty))
    await page.getByRole('spinbutton').nth(2 * i + 1).fill(money(l.price))
  }
  await submit(page, () => page.getByRole('button', { name: 'Simpan' }).click(), /disimpan; stok masuk/)
}

async function count(page: Page, counts: Record<string, number>) {
  await page.goto('/K2/stok-opname/baru')
  await page.getByLabel(label('Tanggal hitung')).fill(OPNAME.date)
  await page.getByLabel(label('Dihitung oleh')).fill(OPNAME.countedBy)
  for (const [code, n] of Object.entries(counts)) {
    await page.getByRole('row').filter({ hasText: `[${code}]` }).getByRole('spinbutton').fill(money(n))
  }
  await page.getByRole('button', { name: /^Posting/ }).click()
  await submit(page, () => page.getByRole('dialog').getByRole('button', { name: 'Ya, posting' }).click(), /diposting/)
}

async function payInvoice(page: Page, e: { date: string; invoice: string; amount: number; note: string }) {
  await page.goto('/K2/hutang')
  await page.getByRole('row').filter({ hasText: e.invoice }).getByRole('button', { name: 'Catat bayar' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(label('Tanggal')).fill(e.date)
  await dialog.getByLabel(label('Jumlah (Rp)')).fill(money(e.amount))
  await dialog.getByLabel(label('Catatan')).fill(e.note)
  await submit(page, () => dialog.getByRole('button', { name: 'Simpan pembayaran' }).click(), /tercatat/)
}

async function receivePelunasan(page: Page, code: string) {
  await page.goto('/K2/siapa-berutang')
  await page.getByRole('row').filter({ hasText: code }).getByRole('button', { name: 'Terima pelunasan' }).click()
  const dialog = page.getByRole('dialog')
  await submit(page, () => dialog.getByRole('button', { name: /^Terima Rp/ }).click(), /Pelunasan .* tersimpan/)
}

// ---- the kasir's side ----------------------------------------------------------------------------------------------------------------

async function ring(page: Page, s: SaleEntry) {
  const search = page.getByLabel('Cari barang')
  for (const l of s.lines) {
    await search.fill(`${l.qty}*${l.code}`)
    await search.press('Enter')
  }
  if (s.buyer) {
    const who = page.getByPlaceholder('Umum (tunai)')
    await who.click()
    await who.fill(s.buyer)
    await page.getByRole('option', { name: s.buyer }).first().click()
    await page.getByRole('radio', { name: /Kredit/ }).click()
  }
  const done = await submit(page, () => page.getByRole('button', { name: /^Simpan/ }).click(), s.payment === 'credit' ? /Kredit/ : /Tunai/)
  // the server's own total of the note is the sum of its lines at the sell prices
  expect(inRupiah(done.flash?.success), `${s.date} note total`).toBe(s.lines.reduce((t, l) => t + l.qty * sellOf[l.code], 0))
}

test('November goes in day by day: purchases, kasir sales, stock count, pelunasan, Hutang', async ({ page, browser, baseURL }) => {
  await signIn(page)
  const expected = expectedK2()
  const kasirContext = await browser.newContext({ baseURL })
  const kasir = await kasirContext.newPage()
  await signIn(kasir, KASIR)
  let kasirDate = ''
  let rung = 0

  for (const ev of TIMELINE) {
    switch (ev.kind) {
      case 'purchase': await buy(page, ev.p); break
      case 'sale':
        if (kasirDate !== ev.date) { await kasir.goto(`/K2/kasir?date=${ev.date}`); kasirDate = ev.date }
        await ring(kasir, ev.s)
        rung++
        break
      case 'opname': await count(page, expected.opnameCounts); break
      case 'pelunasan': await receivePelunasan(page, ev.buyer); break
      case 'payment': await payInvoice(page, ev); break
    }
  }
  expect(rung).toBe(expected.notes)
  await kasirContext.close()
})

test('Biaya Operasional: listrik, gas and sewa once per period', async ({ page }) => {
  await signIn(page)
  await page.goto('/K2/biaya-operasional')
  for (const c of COSTS) {
    await page.getByRole('button', { name: 'Catat biaya' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Tanggal')).fill(c.date)
    await choose(dialog, 'Jenis', c.kind)
    await dialog.getByLabel(label('Jumlah (Rp)')).fill(money(c.amount))
    await dialog.getByLabel(label('Keterangan')).fill(c.note)
    await submit(page, () => dialog.getByRole('button', { name: 'Simpan' }).click(), /dicatat/)
  }
})

// ---- the pages against the ledger --------------------------------------------------------------------------------------------------------

test('K2\'s pages show what the ledger says', async ({ page }) => {
  await signIn(page)
  const e = expectedK2()
  type Totals = { days: number; count: number; amount: number; hpp: number; margin: number; salaries: number; costs: number; net: number }
  const periodIds = (await props<{ choices: { id: string; name: string }[] }>(page, '/K2/laba-rugi')).choices
  const idOf = (name: string) => periodIds.find(p => p.name === name)!.id

  for (const [key, period] of [['P1', PERIODS.P1], ['P2', PERIODS.P2]] as const) {
    const x = e[key]
    const id = idOf(period.name)

    // Laba Rugi Kantin (app/Http/Controllers/Kantin/ProfitController.php): the totals and every day's sales and HPP
    const pl = await props<{ total: Totals; days: { date: string; count: number; amount: number; hpp: number }[] }>(page, `/K2/laba-rugi?period=${id}`)
    expect(pl.total.count, `${key} notes`).toBe(x.count)
    expect(pl.total.days, `${key} days with sales`).toBe(x.days)
    close(pl.total.amount, x.amount, `${key} penjualan`)
    close(pl.total.hpp, x.hpp, `${key} HPP`)
    close(pl.total.margin, x.margin, `${key} laba kotor`)
    close(pl.total.costs, x.costs, `${key} biaya operasional`)
    close(pl.total.salaries, x.salaries, `${key} gaji`)
    close(pl.total.net, x.net, `${key} laba bersih`)
    expect(pl.days.map(d => d.date), `${key} days`).toEqual(Object.keys(x.byDay))
    for (const d of pl.days) {
      expect(d.count, `${d.date} notes`).toBe(x.byDay[d.date].count)
      close(d.amount, x.byDay[d.date].amount, `${d.date} penjualan`)
      close(d.hpp, x.byDay[d.date].hpp, `${d.date} HPP`)
    }

    // the Dasbor of the same period (Kantin\DashboardController): sales, laba kotor, notes, biaya operasional, laba bersih
    const dash = await props<{ sum: Totals; costs: { operating: number; net: number } }>(page, `/K2?period=${id}`)
    expect(dash.sum.count, `${key} dasbor notes`).toBe(x.count)
    close(dash.sum.amount, x.amount, `${key} dasbor penjualan`)
    close(dash.sum.hpp, x.hpp, `${key} dasbor HPP`)
    close(dash.sum.margin, x.margin, `${key} dasbor laba kotor`)
    close(dash.costs.operating, x.costs, `${key} dasbor biaya`)
    close(dash.costs.net, x.net, `${key} dasbor laba bersih`)

    // the owner (Owner\Figures kantin() and pnl()): Ringkasan's sales and margin, Laba Rugi's lines
    const home = await props<{ perCompany: { code: string; sales: number; margin: number }[] }>(page, `/pemilik?periode=${period.code}`)
    const k2 = home.perCompany.find(c => c.code === COMPANIES.K2.code)!
    close(k2.sales, x.amount, `${key} owner sales`)
    close(k2.margin, x.margin, `${key} owner margin`)
    const owner = (await props<{ perCompany: { code: string; pnl: { pendapatan: [string, number][]; hpp: [string, number][]; beban: [string, number][] } }[] }>(page, `/pemilik/laba-rugi?periode=${period.code}`))
      .perCompany.find(c => c.code === COMPANIES.K2.code)!.pnl
    const sum = (rows: [string, number][]) => rows.reduce((s, r) => s + Number(r[1]), 0)
    close(sum(owner.pendapatan), x.amount, `${key} owner pendapatan`)
    close(sum(owner.hpp), x.hpp, `${key} owner HPP`)
    for (const [kind, amount] of Object.entries(x.costsByKind)) {
      close(Number(owner.beban.find(r => r[0] === `Biaya operasional · ${kind}`)?.[1]), amount, `${key} owner beban ${kind}`)
    }
    close(sum(owner.beban), x.costs + x.salaries, `${key} owner beban`)
    close(sum(owner.pendapatan) - sum(owner.hpp) - sum(owner.beban), x.net, `${key} owner laba bersih`)
  }

  // Siapa Berutang: open kredit per person, and the pelunasan that paid one off
  const debts = await props<{ rows: { data: { code: string; credit: number }[] }; totals: { people: number; credit: number }; settled: { label: string; notes: number; amount: number }[] }>(page, '/K2/siapa-berutang?per_page=100')
  expect(debts.rows.data.map(r => r.code).sort(), 'who owes').toEqual(Object.keys(e.debts).sort())
  for (const r of debts.rows.data) close(r.credit, e.debts[r.code], `${r.code} kredit`)
  close(debts.totals.credit, e.debtsTotal, 'total kredit')
  expect(e.paidOff).toHaveLength(1)
  const paid = debts.settled.find(s => s.label.includes(e.paidOff[0].buyer))!
  expect(paid, 'the pelunasan is listed').toBeTruthy()
  expect(paid.notes).toBe(e.paidOff[0].notes)
  close(paid.amount, e.paidOff[0].amount, 'pelunasan')
  expect(BUYERS).toContain(e.paidOff[0].buyer)

  // the owner's Piutang lists the same open kredit under K2
  const piutang = (await props<{ rows: { company: string; open: number }[] }>(page, '/pemilik/piutang')).rows.filter(r => r.company === COMPANIES.K2.code)
  close(piutang.reduce((s, r) => s + r.open, 0), e.debtsTotal, 'owner piutang K2')

  // Hutang: what is left per supplier
  const hutang = await props<{ groups: { supplier: string; left: number; rows: { supplierInvoice: string; paid: number; left: number }[] }[]; aging: { total: number }[] }>(page, '/K2/hutang')
  expect(hutang.groups).toHaveLength(1)
  expect(hutang.groups[0].supplier).toContain(SUPPLIER.code)
  close(hutang.groups[0].left, e.payables.left, 'hutang left')
  expect(hutang.groups[0].rows[0].supplierInvoice).toBe(e.payables.invoice)
  close(hutang.groups[0].rows[0].paid, HUTANG_PAYMENT.amount, 'hutang paid')
  close(hutang.aging.reduce((s, r) => s + Number(r.total), 0), e.payables.left, 'hutang aging')

  // Barang & Stok: on hand, average cost and value per item
  const items = (await props<{ items: { data: { code: string; onHand: number; avg: number; stockValue: number }[] } }>(page, '/K2/barang?per_page=100')).items.data
  expect(items.map(i => i.code).sort()).toEqual(GOODS.map(g => g.code).sort())
  for (const i of items) {
    expect(i.onHand, `${i.code} on hand`).toBeCloseTo(e.stock[i.code].onHand, 2)
    close(i.avg, e.stock[i.code].avg, `${i.code} HPP rata-rata`)
    close(i.stockValue, e.stock[i.code].value, `${i.code} nilai stok`)
  }

  // Penjualan lists every note, and KT (the sample's Kantin) did not move
  const sales = await props<{ sales: { total: number }; sum: number }>(page, '/K2/penjualan?per_page=25')
  expect(sales.sales.total).toBe(e.notes)
  close(sales.sum, e.salesTotal, 'penjualan total')
  const kt = await ktNovember(page)
  close(kt.sales, ktBefore.sales, 'KT Penjualan November')
  for (const k of ['P1', 'P2'] as const) {
    close(kt[k].sales, ktBefore[k].sales, `KT ${k} sales`)
    close(kt[k].margin, ktBefore[k].margin, `KT ${k} margin`)
  }
})
