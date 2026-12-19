import { expect, type Locator, type Page, test } from '@playwright/test'
import { COMPANIES, MECHANICS, PERIODS } from './ledger/shared'
import {
  COSTS, events, expectedW2, MECHANIC_PHONES, OPNAME, OWNERS, PARTS, PURCHASE_PAYMENTS, PURCHASES, RECEIPTS, SERVICES, STAFF_W2, SUPPLIER,
  VEHICLES, WORK_ORDERS, type PurchaseEntry, type WorkOrderEntry,
} from './ledger/w2'
import { choose, label, money, pick, props, signIn, submit } from './lib'

// Step 3 (W2 Bengkel Borneo's November): Kepala W2 types the masters, stock, work orders, payments and costs through the UI;
// the owner then reads W2's pages (and H2's bills, the potong list, WS) and they must equal expectedW2().
test.use({ timezoneId: 'Asia/Makassar' }) // the business zone, so a typed time lands on the day it says
test.describe.configure({ mode: 'serial' })

const W2 = `/${COMPANIES.W2.code}`
const expected = expectedW2()
const woNumber: Record<string, string> = {}
const purchaseNumber: Record<string, string> = {}
let wsBefore: Record<string, number>

const save = (page: Page, text?: string | RegExp) => submit(page, () => page.getByRole('button', { name: 'Simpan', exact: true }).click(), text)

/** Type into a Pick / PickMany search box (no label in a table cell) and click the option that contains `text`. */
async function pickInto(page: Page, input: Locator, text: string) {
  await input.click()
  await input.fill(text)
  await page.getByRole('option', { name: text }).first().click()
}

/** WS's Dasbor for November, as a range: what must stay as it was. */
const wsKpis = async (page: Page) => {
  const k = (await props<{ kpis: Record<string, number> }>(page, '/WS?view=range&from=2026-11-01&to=2026-11-30')).kpis
  return { sales: k.sales, orders: k.orders, toHauling: k.toHauling }
}

test('Kepala W2 sets up the masters: customers, parts, services, mechanics, vehicles, staff', async ({ page }) => {
  await signIn(page)
  wsBefore = await wsKpis(page)
  await page.context().clearCookies()
  await signIn(page, 'kepala.w2@armada.test')

  // customers that own the outside vehicles
  await page.goto(`${W2}/kontak`)
  for (const c of OWNERS) {
    await page.getByRole('button', { name: 'Tambah kontak' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Kode')).fill(c.code)
    await dialog.getByLabel(label('Nama')).fill(c.name)
    await dialog.getByRole('checkbox', { name: 'Pelanggan', exact: true }).click()
    await save(page)
  }

  // Barang & Stok: parts (some bought by a pack) and services
  await page.goto(`${W2}/barang`)
  for (const p of PARTS) {
    await page.getByRole('button', { name: 'Tambah barang' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Kode')).fill(p.code)
    await dialog.getByLabel(label('Nama')).fill(p.name)
    await dialog.getByLabel(label('Satuan')).fill(p.unit)
    await dialog.getByLabel(label('Stok minimum')).fill(String(p.min))
    if (p.pack) {
      await dialog.getByLabel(label('Satuan beli (opsional)')).fill(p.pack.unit)
      await dialog.getByLabel(label(`Isi per ${p.pack.unit}`)).fill(String(p.pack.size))
    }
    await dialog.getByLabel(label(`Harga beli per ${p.unit} (Rp)`)).fill(money(p.buy))
    await dialog.getByLabel(label('Harga jual (Rp)')).fill(money(p.sell))
    await save(page, p.name)
  }
  for (const s of SERVICES) {
    await page.getByRole('button', { name: 'Tambah barang' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Kode')).fill(s.code)
    await dialog.getByLabel(label('Nama')).fill(s.name)
    await choose(dialog, 'Jenis', 'Jasa')
    await dialog.getByLabel(label('Satuan')).fill('job')
    await dialog.getByLabel(label('Fee (Rp)')).fill(money(s.fee))
    await save(page, s.name)
  }
  const items = (await props<{ items: { data: { code: string; kind: string; buyPrice: number; sellPrice: number; packSize: number | null }[] } }>(page, `${W2}/barang?per_page=100`)).items.data
  expect(items.map(i => i.code).sort()).toEqual([...PARTS.map(p => p.code), ...SERVICES.map(s => s.code)].sort())
  for (const p of PARTS) expect(items.find(i => i.code === p.code), p.code).toMatchObject({ kind: 'part', buyPrice: p.buy, sellPrice: p.sell, packSize: p.pack?.size ?? null })

  // Mekanik: BMK-01/02 are contacts with the Mekanik role made in setup on H2's Kontak, so in no Bengkel yet; the edit
  // defaults Bengkel to this one, so saving their phone number makes them W2's (and only W2's) mechanics
  await page.goto(`${W2}/mekanik`)
  for (const m of MECHANICS) {
    await page.getByRole('row').filter({ hasText: m.code }).getByRole('button', { name: 'Ubah' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('No. HP')).fill(MECHANIC_PHONES[m.code])
    await save(page, m.name)
  }
  const { mechanics: { data: mechanics }, here } = await props<{ mechanics: { data: { code: string; phone: string; bengkels: number[] }[] }; here: number }>(page, `${W2}/mekanik`)
  for (const m of MECHANICS) {
    expect(mechanics.find(x => x.code === m.code)?.phone).toBe(MECHANIC_PHONES[m.code])
    expect(mechanics.find(x => x.code === m.code)?.bengkels, `${m.code} works at W2`).toEqual([here])
  }
  // W2's job picker offers only its own mechanics, not WS's
  const offered = (await props<{ options: { mechanics: { label: string }[] } }>(page, `${W2}/work-order/baru`)).options.mechanics.map(o => o.label)
  expect(offered).toEqual(MECHANICS.map(m => `[${m.code}] ${m.name}`))

  // Kendaraan: three outside vehicles with their owner (H2's four trucks are already there as Internal)
  await page.goto(`${W2}/kendaraan`)
  for (const v of VEHICLES) {
    await page.getByRole('button', { name: 'Tambah kendaraan' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Kode / plat')).fill(v.code)
    await choose(dialog, 'Jenis', 'Eksternal')
    await pick(dialog, 'Pemilik', `[${v.owner}]`)
    await save(page, v.code)
  }
  const vehicles = (await props<{ vehicles: { data: { code: string; type: string }[] } }>(page, `${W2}/kendaraan?per_page=100`)).vehicles.data
  expect(vehicles.filter(v => v.type === 'external').map(v => v.code).sort()).toEqual(VEHICLES.map(v => v.code).sort())

  // Gaji Karyawan: BK-03 on the payroll with her base pay (set up only; the close step runs it)
  await page.goto(`${W2}/gaji`)
  await page.getByRole('button', { name: 'Tambah karyawan' }).click()
  const dialog = page.getByRole('dialog')
  await pick(dialog, 'Karyawan', `[${STAFF_W2.code}]`)
  await dialog.getByLabel(label('Gaji pokok (Rp)')).fill(money(STAFF_W2.basePay))
  await dialog.getByLabel(label('Jabatan')).fill(STAFF_W2.position)
  await save(page)
})

async function enterPurchase(page: Page, p: PurchaseEntry) {
  await page.goto(`${W2}/pembelian/baru`)
  await page.getByLabel(label('Tanggal')).fill(p.date)
  await pickInto(page, page.getByPlaceholder('Cari pemasok…'), `[${SUPPLIER}]`)
  await page.getByLabel(label('No. faktur pemasok')).fill(p.invoice)
  if (p.payment === 'credit') {
    await choose(page, 'Pembayaran', 'Kredit')
    await page.getByLabel(label('Jatuh tempo')).fill(p.due!)
  }
  const rows = page.locator('table tbody tr')
  for (const [i, l] of p.lines.entries()) {
    if (i > 0) await page.getByRole('button', { name: 'Tambah barang' }).click()
    const row = rows.nth(i)
    await pickInto(page, row.locator('td[data-label="Barang"] input').first(), `[${l.item}]`) // a pack item comes in its pack unit
    await row.locator('td[data-label="Qty"] input').fill(String(l.qty))
    await row.locator('td[data-label="Harga beli"] input').fill(money(l.price))
  }
  const after = await save(page, /disimpan/)
  purchaseNumber[p.id] = after.purchase.number
}

async function enterWorkOrder(page: Page, w: WorkOrderEntry) {
  await page.goto(`${W2}/work-order/baru`)
  await pickInto(page, page.getByPlaceholder('Cari plat…'), w.vehicle) // picking a vehicle resets the payment to Kredit and bills its owner
  await page.getByLabel(label('Masuk')).fill(w.in)
  await page.getByLabel(label('Keluar')).fill(w.out)
  await page.getByLabel(label('Keluhan')).fill(w.complaint)
  if (w.payment !== 'credit') await choose(page, 'Pembayaran', w.payment === 'cash' ? 'Tunai' : 'Potong')
  if (w.billTo) await pickInto(page, page.getByLabel(label('Ditagih ke')), `[${w.billTo}]`)

  const [partTable, serviceTable] = [page.locator('table').nth(0), page.locator('table').nth(1)]
  for (const [i, l] of w.parts.entries()) {
    await page.getByRole('button', { name: 'Tambah barang' }).click()
    const row = partTable.locator('tbody tr').nth(i)
    await pickInto(page, row.locator('td[data-label="Barang"] input').first(), `[${l.item}]`)
    await row.locator('td[data-label="Qty"] input').fill(String(l.qty))
    await row.locator('td[data-label="Harga jual"] input').fill(money(l.price ?? PARTS.find(p => p.code === l.item)!.sell))
  }
  for (const [i, l] of w.services.entries()) {
    await page.getByRole('button', { name: 'Tambah jasa' }).click()
    const row = serviceTable.locator('tbody tr').nth(i)
    await pickInto(page, row.locator('td[data-label="Jasa"] input').first(), `[${l.item}]`)
    for (const m of l.mechanics) await pickInto(page, row.locator('td[data-label="Mekanik"] input').first(), `[${m}]`)
    await row.locator('td[data-label="Qty"] input').fill(String(l.qty ?? 1))
    await row.locator('td[data-label="Fee"] input').fill(money(l.price ?? SERVICES.find(s => s.code === l.item)!.fee))
  }
  const after = await save(page, /dibuat/)
  woNumber[w.id] = after.workOrder.number
  expect(after.workOrder, w.id).toMatchObject({ done: true, total: expected.orders[w.id].total })
}

async function enterOpname(page: Page) {
  await page.goto(`${W2}/stok-opname/baru`)
  await page.getByLabel(label('Tanggal hitung')).fill(OPNAME.date)
  await page.getByLabel(label('Dihitung oleh')).fill(OPNAME.countedBy)
  for (const c of expected.opname.counts) {
    await page.getByRole('row').filter({ hasText: `[${c.item}]` }).getByRole('spinbutton').fill(String(c.counted))
  }
  await page.getByRole('button', { name: /^Posting/ }).click()
  await submit(page, () => page.getByRole('button', { name: 'Ya, posting' }).click(), /diposting/)
}

test('Kepala W2 types the purchases, the stock opname and the work orders in date order', async ({ page }) => {
  await signIn(page, 'kepala.w2@armada.test')
  for (const e of events()) {
    if (e.kind === 'purchase') await enterPurchase(page, e.purchase)
    else if (e.kind === 'wo') await enterWorkOrder(page, e.wo)
    else await enterOpname(page)
  }
  // nothing is left open
  const list = await props<{ counts: { open: number; done: number } }>(page, `${W2}/work-order?tab=open`)
  expect(list.counts).toEqual({ open: 0, done: WORK_ORDERS.length })
})

test('Kepala W2 records the payments (Piutang, Hutang) and the running costs', async ({ page }) => {
  await signIn(page, 'kepala.w2@armada.test')

  await page.goto(`${W2}/piutang`)
  for (const r of RECEIPTS) {
    await page.getByRole('row').filter({ hasText: woNumber[r.wo] }).getByRole('button', { name: 'Catat bayar' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Tanggal')).fill(r.date)
    await dialog.getByLabel(label('Jumlah (Rp)')).fill(money(r.amount === 'all' ? expected.orders[r.wo].total : r.amount))
    await dialog.getByLabel(label('Catatan')).fill(r.note)
    await submit(page, () => dialog.getByRole('button', { name: 'Simpan pembayaran' }).click(), /tercatat/)
  }

  await page.goto(`${W2}/hutang`)
  for (const r of PURCHASE_PAYMENTS) {
    await page.getByRole('row').filter({ hasText: purchaseNumber[r.purchase] }).getByRole('button', { name: 'Catat bayar' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Tanggal')).fill(r.date)
    await dialog.getByLabel(label('Jumlah (Rp)')).fill(money(r.amount))
    await dialog.getByLabel(label('Catatan')).fill(r.note)
    await submit(page, () => dialog.getByRole('button', { name: 'Simpan pembayaran' }).click(), /tercatat/)
  }

  await page.goto(`${W2}/biaya-operasional`)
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

const close = (actual: number, want: number, what: string) => expect(actual, what).toBeCloseTo(want, 0)

test('W2\'s pages show what the ledger works out', async ({ page }) => {
  await signIn(page)
  const choices = (await props<{ choices: { id: string; from: string }[] }>(page, `${W2}/komisi`)).choices
  const periodId = (from: string) => choices.find(c => c.from === from)!.id
  const potongTotal = expected.potong.reduce((s, p) => s + p.amount, 0)

  for (const [key, period] of [['P1', PERIODS.P1], ['P2', PERIODS.P2]] as const) {
    const want = expected[key]
    const id = periodId(period.from)

    // Dasbor: sales, parts, services, margin, to Hauling, credit, commission, laba bersih
    const { kpis } = await props<{ kpis: Record<string, number | null> }>(page, `${W2}?period=${id}`)
    const k = (name: string) => kpis[name] as number
    close(k('sales'), want.sales, `${key} sales`)
    expect(k('orders'), `${key} orders`).toBe(want.orders)
    close(k('services'), want.services, `${key} services`)
    close(k('partSales'), want.partSales, `${key} part sales known`)
    expect(kpis.partMargin as number, `${key} part margin`).toBeCloseTo(want.partMargin!, 3)
    close(k('toHauling'), want.toHauling, `${key} to Hauling`)
    close(k('commission'), want.commission, `${key} commission`)
    close(k('net'), want.net, `${key} laba bersih`)
    close(k('credit'), expected.receivableTotal, `${key} credit (open, as of today)`)
    close(k('creditHauling'), expected.receivables.hauling, `${key} credit to Hauling`)
    close(k('potong'), potongTotal, `${key} open potong`)
    expect(k('open'), `${key} left in the workshop`).toBe(0)

    // Komisi Mekanik: the preview per mechanic (not posted)
    const rows = (await props<{ rows: { mechanic: string; share: number; deductions: number; posted: boolean }[] }>(page, `${W2}/komisi?period=${id}`)).rows
    for (const m of MECHANICS) {
      const row = rows.find(r => r.mechanic.includes(`[${m.code}]`))!
      close(row.share, want.byMechanic[m.code] ?? 0, `${key} commission ${m.code}`)
      expect(row.posted).toBe(false)
    }
  }

  // Laba Rugi of the owner (Figures::workshop and the beban lines), per period
  for (const [key, period] of [['P1', PERIODS.P1], ['P2', PERIODS.P2]] as const) {
    const want = expected[key]
    const pnl = (await props<{ perCompany: { code: string; pnl: { pendapatan: [string, number][]; hpp: [string, number][]; beban: [string, number][] } }[] }>(page, `/pemilik/laba-rugi?periode=${period.code}`))
      .perCompany.find(c => c.code === 'W2')!.pnl
    const line = (rows: [string, number][], name: string) => rows.find(r => r[0].startsWith(name))?.[1] ?? 0
    close(line(pnl.pendapatan, 'Penjualan sparepart'), want.parts, `${key} Penjualan sparepart`)
    close(line(pnl.pendapatan, 'Jasa servis'), want.services, `${key} Jasa servis`)
    close(line(pnl.hpp, 'HPP sparepart'), want.hpp, `${key} HPP sparepart`)
    close(line(pnl.beban, 'Komisi mekanik'), want.commission, `${key} Komisi mekanik`)
    for (const [name, v] of Object.entries(want.costs)) close(line(pnl.beban, name), v, `${key} ${name}`)
    close(line(pnl.beban, 'Gaji karyawan'), want.salary, `${key} Gaji karyawan`)
  }

  // Piutang: open per customer; the internal jobs are owed by Hauling
  const piutang = await props<{ groups: { billTo: string; left: number }[] }>(page, `${W2}/piutang`)
  for (const o of OWNERS) {
    const left = piutang.groups.filter(g => g.billTo.includes(`[${o.code}]`)).reduce((s, g) => s + g.left, 0)
    close(left, expected.receivables[o.code] ?? 0, `Piutang ${o.code}`)
  }
  close(piutang.groups.filter(g => !g.billTo.includes('[BW-')).reduce((s, g) => s + g.left, 0), expected.receivables.hauling, 'Piutang Hauling')

  // Hutang: open per supplier
  const hutang = await props<{ groups: { supplier: string; left: number }[] }>(page, `${W2}/hutang`)
  expect(hutang.groups).toHaveLength(1)
  expect(hutang.groups[0].supplier).toContain(`[${SUPPLIER}]`)
  close(hutang.groups[0].left, expected.payables[SUPPLIER], 'Hutang BS-01')

  // stock on hand per part and what it is worth
  const stock = await props<{ items: { data: { code: string; onHand: number }[] }; stockValue: number }>(page, `${W2}/barang?per_page=100&kind=part`)
  for (const p of PARTS) expect(stock.items.data.find(i => i.code === p.code)?.onHand, `stock ${p.code}`).toBeCloseTo(expected.onHand[p.code], 4)
  close(stock.stockValue, expected.stockValue, 'stock value')

  // H2: each internal job is a Bengkel expense on its truck and date
  const bills = (await props<{ expenses: { data: { truck: string; date: string; amount: number; note: string; fromWorkshop: boolean }[] } }>(page, '/H2/biaya?kind=workshop&per_page=100')).expenses.data
    .filter(e => e.note.startsWith(COMPANIES.W2.name))
  const key = (r: { truck: string; date: string; amount: number }) => `${r.truck} ${r.date} ${Math.round(r.amount)}`
  expect(bills.map(key).sort()).toEqual(expected.haulingBills.map(key).sort())
  for (const b of bills) expect(b.fromWorkshop).toBe(true)

  // Potongan: the driver's potong rows from W2, waiting for BD-02's slip
  const deductions = (await props<{ rows: { contact: string; company: string; date: string; amount: number; source: string; note: string }[] }>(page, '/pemilik/potongan')).rows
    .filter(r => r.company === 'W2')
  expect(deductions.map(r => `${r.contact} ${r.date} ${Math.round(r.amount)} ${r.source}`).sort())
    .toEqual(expected.potong.map(p => `[BD-02] Budi Hartono ${p.date} ${Math.round(p.amount)} work_order`).sort())
  for (const p of expected.potong) expect(deductions.find(r => r.date === p.date)!.note).toBe(`${woNumber[p.wo]} · ${p.vehicle}`)

  // WS is as it was: none of these jobs reached it
  expect(await wsKpis(page)).toEqual(wsBefore)
})
