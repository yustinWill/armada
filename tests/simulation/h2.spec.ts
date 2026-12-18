import { expect, test, type Browser, type Page } from '@playwright/test'
import { CLAIMS, EXPENSES, PAYROLL, PLACES, RATES, ROUTES, SETTINGS, TRIPS, CANCELLED_TRIPS, expectedH2, nameOf, type ClaimEntry, type TripEntry } from './ledger/h2'
import { DRIVERS, PERIODS, TRUCKS } from './ledger/shared'
import { choose, label, money, pick, props, signIn, submit } from './lib'

// Step 2a: H2's November, typed in through the UI. The owner makes the masters and decides the claims; admin.h2 enters the
// daily work (surat tugas, tiba, klaim solar, biaya lain). The last test reads H2's own pages and ties them to expectedH2().
test.describe.configure({ mode: 'serial' })

const tripNumber = new Map<string, string>() // ledger key -> ST-…
const claimNumber = new Map<string, string>() // ledger key -> KL-…

async function user(browser: Browser, baseURL: string | undefined, email: string): Promise<Page> {
  const page = await (await browser.newContext({ baseURL })).newPage()
  await signIn(page, email)
  return page
}
const OWNER = 'owner@armada.test'
const ADMIN = 'admin.h2@armada.test'
const num = (s: unknown) => Number(s)

test('the owner sets up H2: settings, pits and port, routes with wages, customer rates, staff pay', async ({ page }) => {
  await signIn(page, OWNER)

  await page.goto('/H2/pengaturan-hauling')
  await page.getByLabel(label('Uang jalan')).fill(String(SETTINGS.advancePct))
  await page.getByLabel(label('Toleransi solar')).fill(String(SETTINGS.toleranceFuelPct))
  await page.getByLabel(label('Atau liter per ritase')).fill(String(SETTINGS.toleranceFuelLiters))
  await page.getByLabel(label('Harga solar pelabuhan')).fill(String(SETTINGS.portPrice))
  await page.getByLabel(label('Harga solar tangki WSTA')).fill(String(SETTINGS.wstaPrice))
  await submit(page, () => page.getByRole('button', { name: 'Simpan' }).click(), /Pengaturan tersimpan/)

  await page.goto('/H2/pit-pelabuhan')
  for (const p of PLACES) {
    await page.getByRole('button', { name: 'Tambah lokasi' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Kode')).fill(p.code)
    await dialog.getByLabel(label('Nama')).fill(p.name)
    await choose(dialog, 'Jenis', p.kind)
    await submit(page, () => dialog.getByRole('button', { name: 'Simpan' }).click())
  }

  await page.goto('/H2/rute')
  for (const r of ROUTES) {
    await page.getByRole('button', { name: 'Tambah rute' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Kode')).fill(r.code)
    await pick(dialog, 'Dari (pit)', r.from)
    await pick(dialog, 'Ke (pelabuhan)', r.to)
    await dialog.getByLabel(label('Jarak (km)')).fill(String(r.km))
    await dialog.getByLabel(label('Standar solar per ritase (L)')).fill(String(r.standardLiters))
    await dialog.getByLabel(label('Upah standar (Rp)')).fill(money(r.defaultWage))
    const wages = Object.entries(r.wages)
    for (const [i, [truck, amount]] of wages.entries()) { // the wage rows have no label: they are the n-th "Cari truk…" box and "Rp" field
      await dialog.getByRole('button', { name: 'Tambah truk' }).click()
      const box = dialog.getByPlaceholder('Cari truk…').nth(i)
      await box.click()
      await box.fill(truck)
      await page.getByRole('option', { name: truck }).first().click()
      await dialog.getByPlaceholder('Rp').nth(i).fill(money(amount))
    }
    await submit(page, () => dialog.getByRole('button', { name: 'Simpan' }).click(), new RegExp(r.code))
  }

  await page.goto('/H2/pelanggan')
  for (const r of RATES) {
    await page.getByRole('button', { name: 'Tambah tarif' }).click()
    const dialog = page.getByRole('dialog')
    await pick(dialog, 'Pelanggan', nameOf.customer(r.customer))
    await dialog.getByLabel(label('Berlaku mulai')).fill(r.from)
    await dialog.getByLabel(label('Tarif (Rp per ton-km)')).fill(String(r.rate))
    await choose(dialog, 'Berat yang ditagih', r.basisLabel)
    await dialog.getByLabel(label('Toleransi susut (%)')).fill(String(r.tolerancePct))
    await submit(page, () => dialog.getByRole('button', { name: 'Simpan' }).click(), /Tarif tersimpan/)
  }

  // the staff's base pay (Gaji Karyawan): set up only, payroll is run by the close step
  await page.goto('/H2/gaji')
  for (const s of PAYROLL) {
    await page.getByRole('button', { name: 'Tambah karyawan' }).click()
    const dialog = page.getByRole('dialog')
    await pick(dialog, 'Karyawan', s.name)
    await dialog.getByLabel(label('Gaji pokok (Rp)')).fill(money(s.basePay))
    await dialog.getByLabel(label('Jabatan')).fill(s.position)
    await submit(page, () => dialog.getByRole('button', { name: 'Simpan' }).click(), /masuk daftar gaji/)
  }
  const pay = await props<{ rows: { employee: string; base: number }[] }>(page, '/H2/gaji')
  for (const s of PAYROLL) expect(pay.rows.find(r => r.employee.includes(s.name))?.base, s.name).toBe(s.basePay)
})

/** Berangkat: the Surat Tugas as the pit admin types it; returns its number from the toast. */
async function issue(page: Page, t: TripEntry): Promise<string> {
  await page.getByRole('button', { name: 'Buat surat tugas' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(label('Tanggal')).fill(t.date)
  await pick(dialog, 'Truk', t.truck)
  await pick(dialog, 'Sopir', nameOf.driver(t.driver))
  await pick(dialog, 'Rute', t.route)
  await pick(dialog, 'Pelanggan', nameOf.customer(t.customer))
  await dialog.getByLabel(label('No. DO')).fill(t.doNumber)
  if (t.pitKg) await dialog.getByLabel(label('Netto tambang (kg)')).fill(String(t.pitKg))
  const after = await submit(page, () => dialog.getByRole('button', { name: 'Buat', exact: true }).click(), /Surat tugas ST-/)
  return String(after.flash.success).match(/ST-\d+-\d+/)![0]
}

test('admin.h2 enters every trip: Berangkat, then Tiba with the destination weight', async ({ browser, baseURL }) => {
  const admin = await user(browser, baseURL, ADMIN)
  await admin.goto('/H2/surat-tugas')
  for (const t of TRIPS) {
    const number = await issue(admin, t)
    tripNumber.set(t.key, number)
    // the only trip waiting for Tiba is the one just made
    const row = admin.getByRole('row').filter({ hasText: number })
    await row.getByRole('button', { name: 'Catat tiba' }).click()
    const dialog = admin.getByRole('dialog')
    await dialog.getByLabel(label('Netto tujuan (kg)')).fill(String(t.destinationKg))
    await submit(admin, () => dialog.getByRole('button', { name: 'Simpan tiba' }).click(), /Timbangan ST-.* tersimpan/)
  }
  expect(tripNumber.size).toBe(TRIPS.length)
  const done = await props<{ counts: { open: number; done: number } }>(admin, '/H2/surat-tugas')
  expect(num(done.counts.open)).toBe(0)
  expect(num(done.counts.done)).toBe(TRIPS.length)
})

test('the owner cancels three surat tugas (Batal)', async ({ browser, baseURL }) => {
  const owner = await user(browser, baseURL, OWNER)
  await owner.goto('/H2/surat-tugas')
  for (const t of CANCELLED_TRIPS) {
    const number = await issue(owner, t)
    await owner.getByRole('row').filter({ hasText: number }).getByRole('button', { name: 'Batalkan' }).click()
    await submit(owner, () => owner.getByRole('dialog').getByRole('button', { name: 'Ya, batalkan' }).click(), /dibatalkan/)
  }
  const all = await props<{ counts: { open: number; done: number; total: number } }>(owner, '/H2/surat-tugas?tab=all')
  expect(num(all.counts.open)).toBe(0)
  expect(num(all.counts.total)).toBe(TRIPS.length + CANCELLED_TRIPS.length)
})

test('admin.h2 enters one klaim solar per truck per week, linked to that week\'s trips', async ({ browser, baseURL }) => {
  const admin = await user(browser, baseURL, ADMIN)
  await admin.goto('/H2/klaim-solar')
  for (const c of CLAIMS) {
    await admin.getByRole('button', { name: 'Klaim baru' }).click()
    const dialog = admin.getByRole('dialog')
    await dialog.getByLabel(label('Tanggal')).fill(c.date)
    await pick(dialog, 'Truk', c.truck)
    await pick(dialog, 'Sopir', nameOf.driver(c.driver))
    for (const key of c.trips) await dialog.getByRole('checkbox', { name: new RegExp(tripNumber.get(key)!) }).click()
    await dialog.getByLabel(label('Liter di pelabuhan')).fill(String(c.portLiters))
    await dialog.getByLabel(label('Liter dari tangki WSTA')).fill(String(c.wstaLiters))
    const after = await submit(admin, () => dialog.getByRole('button', { name: 'Simpan' }).click(), /Klaim KL-/)
    claimNumber.set(c.key, String(after.flash.success).match(/KL-\d+-\d+/)![0])
  }
  expect(claimNumber.size).toBe(CLAIMS.length)
})

async function decide(owner: Page, c: ClaimEntry, button: 'Setujui' | 'Potong') {
  await owner.goto('/H2/klaim-solar')
  await owner.getByRole('row').filter({ hasText: claimNumber.get(c.key)! }).getByRole('button', { name: button }).click()
  await submit(owner, () => owner.getByRole('dialog').getByRole('button', { name: button, exact: true }).click(), button === 'Potong' ? /dipotong/ : /disetujui/)
}

test('the owner decides the claims over standard, then approves the rest in bulk', async ({ browser, baseURL }) => {
  const owner = await user(browser, baseURL, OWNER)
  await decide(owner, CLAIMS.find(c => c.decision === 'potong')!, 'Potong')
  await decide(owner, CLAIMS.find(c => c.decision === 'setujui')!, 'Setujui')

  await owner.goto('/H2/klaim-solar')
  const rest = CLAIMS.filter(c => c.decision === 'bulk').length
  await owner.getByRole('button', { name: `Setujui ${rest} dalam toleransi` }).click()
  await submit(owner, () => owner.getByRole('dialog').getByRole('button', { name: 'Setujui semua' }).click(), new RegExp(`${rest} klaim disetujui`))
  const left = await props<{ counts: { pending: number; approved: number; deducted: number } }>(owner, '/H2/klaim-solar')
  expect(num(left.counts.pending)).toBe(0)
})

test('admin.h2 enters Biaya Lain across both periods', async ({ browser, baseURL }) => {
  const admin = await user(browser, baseURL, ADMIN)
  await admin.goto('/H2/biaya')
  for (const e of EXPENSES) {
    await admin.getByRole('button', { name: 'Catat biaya' }).click()
    const dialog = admin.getByRole('dialog')
    await dialog.getByLabel(label('Tanggal')).fill(e.date)
    await pick(dialog, 'Truk', e.truck)
    await choose(dialog, 'Jenis', e.kind)
    await dialog.getByLabel(label('Jumlah (Rp)')).fill(money(e.amount))
    await dialog.getByLabel(label('Keterangan')).fill(e.note)
    await submit(admin, () => dialog.getByRole('button', { name: 'Simpan' }).click(), /Biaya BL-.* dicatat/)
  }
  const all = await props<{ total: number }>(admin, '/H2/biaya?view=all')
  expect(num(all.total)).toBeCloseTo(EXPENSES.reduce((s, e) => s + e.amount, 0), 0)
})

// ---- H2's own pages equal what the ledger says -------------------------------------------------------------------------
test('H2\'s pages show what the ledger works out', async ({ page }) => {
  await signIn(page, OWNER)
  const want = expectedH2()
  const listed = await props<{ periods: { id: string; name: string; from: string; to: string }[] }>(page, '/H2/surat-tugas')
  const idOf = (from: string) => listed.periods.find(p => p.from === from)!.id
  const spans = [
    { name: 'P1', id: idOf(PERIODS.P1.from), want: want.P1 },
    { name: 'P2', id: idOf(PERIODS.P2.from), want: want.P2 },
  ]
  const close = (got: unknown, expected: number, what: string) => expect(num(got), what).toBeCloseTo(expected, 0)

  for (const { name, id, want: w } of spans) {
    // Dasbor
    const dash = await props<{ kpis: Record<string, number>; money: Record<string, number> }>(page, `/H2?period=${id}`)
    close(dash.kpis.trips, w.trips, `${name} Dasbor trips`)
    close(dash.kpis.tonnes, Math.round(w.tonnes), `${name} Dasbor tonnes`)
    close(dash.kpis.income, w.income, `${name} Dasbor income`)
    close(dash.kpis.profit, w.profit, `${name} Dasbor laba`)
    for (const k of ['income', 'wages', 'fuel', 'other', 'leasing', 'profit'] as const) close(dash.money[k], w[k], `${name} Dasbor money.${k}`)

    // Kinerja Truk, tab Laba periode
    const status = await props<{ profit: { rows: Record<string, any>[] } }>(page, `/H2/status-truk?tampil=laba&period=${id}`)
    expect(status.profit.rows.map(r => r.truck).sort(), `${name} trucks`).toEqual(TRUCKS.map(t => t.code))
    for (const t of TRUCKS) {
      const got = status.profit.rows.find(r => r.truck === t.code)!
      const exp = w.trucks[t.code]
      for (const k of ['trips', 'income', 'wages', 'fuel', 'other', 'leasing', 'profit'] as const) close(got[k], exp[k], `${name} ${t.code} ${k}`)
      close(got.tonnes, exp.tonnes, `${name} ${t.code} tonnes`)
      expect(got.workshop, `${name} ${t.code} workshop`).toBe(0)
      expect(got.partner ?? null, `${name} ${t.code} partner`).toBe(exp.partner)
      expect(got.own, `${name} ${t.code} own`).toBe(!t.partner)
      if (name === 'P2') close(got.carried, want.carried[t.code], `P2 ${t.code} carried`)
    }

    // Laporan Sopir and Rute
    const drivers = await props<{ rows: Record<string, any>[] }>(page, `/H2/laporan/sopir?period=${id}`)
    for (const d of DRIVERS) {
      const got = drivers.rows.find(r => String(r.driver).includes(d.code))
      const exp = w.drivers[d.code]
      if (!exp.trips) { expect(got, `${name} ${d.code} has no trips`).toBeUndefined(); continue }
      expect(got, `${name} ${d.code}`).toBeTruthy()
      for (const k of ['trips', 'income', 'wages', 'days', 'trucks'] as const) close(got![k], exp[k], `${name} ${d.code} ${k}`)
      close(got!.tonnes, exp.tonnes, `${name} ${d.code} tonnes`)
      expect(num(got!.fuel_variance), `${name} ${d.code} fuel`).toBeCloseTo(exp.fuelVariance, 4)
    }
    const routes = await props<{ rows: Record<string, any>[] }>(page, `/H2/laporan/rute?period=${id}`)
    for (const r of ROUTES) {
      const got = routes.rows.find(x => String(x.route).includes(`[${r.code}]`))!
      const exp = w.routes[r.code]
      for (const k of ['trips', 'income', 'wages', 'trucks'] as const) close(got[k], exp[k], `${name} ${r.code} ${k}`)
      close(got.tonnes, exp.tonnes, `${name} ${r.code} tonnes`)
      // Productivity::byRoute once divided integers on sqlite and truncated this (fixed with ProductivityTest, 2026-12-12)
      expect(num(got.fuel_variance), `${name} ${r.code} fuel`).toBeCloseTo(exp.fuelVariance, 4)
    }
  }

  // the whole month on the Dasbor (a range: leasing once per touched period) and on Kinerja Truk
  const range = `view=range&from=${PERIODS.P1.from}&to=${PERIODS.P2.to}`
  const month = await props<{ kpis: Record<string, number> }>(page, `/H2?${range}`)
  close(month.kpis.trips, want.month.trips, 'month trips')
  close(month.kpis.income, want.month.income, 'month income')
  close(month.kpis.profit, want.month.profit, 'month laba')
  const monthTrucks = await props<{ profit: { rows: Record<string, any>[] } }>(page, `/H2/status-truk?tampil=laba&${range}`)
  for (const t of TRUCKS) close(monthTrucks.profit.rows.find(r => r.truck === t.code)!.profit, want.month.trucks[t.code].profit, `month ${t.code} profit`)

  // Klaim Solar: a count per status, every claim and what is over
  const claims = await props<{ counts: Record<string, number>; claims: { data: Record<string, any>[] } }>(page, '/H2/klaim-solar?tab=all&view=all&per_page=100')
  expect(num(claims.counts.pending), 'Menunggu').toBe(want.claims.pending)
  expect(num(claims.counts.approved), 'Disetujui').toBe(want.claims.approved)
  expect(num(claims.counts.deducted), 'Dipotong').toBe(want.claims.deducted)
  expect(claims.claims.data.length).toBe(want.claims.count)
  expect(claims.claims.data.filter(c => c.over).length, 'claims over the tolerance').toBe(want.claims.over)
  close(claims.claims.data.reduce((s, c) => s + c.amount, 0), want.claims.amount, 'claims amount')
  const potongRow = claims.claims.data.find(c => c.status === 'deducted')!
  close(potongRow.excess, want.potong.amount, 'Potong claim excess')

  // the open potong on the driver (Potongan, owner and accountant only)
  const potongan = await props<{ rows: { company: string; contact: string; amount: number; source: string; date: string }[] }>(page, '/pemilik/potongan')
  const mine = potongan.rows.filter(r => r.company === 'H2')
  expect(mine, 'H2 potong rows').toHaveLength(1)
  expect(mine[0].contact).toContain(want.potong.driver)
  expect(mine[0].source).toBe('fuel_claim')
  expect(mine[0].date).toBe(want.potong.date)
  close(mine[0].amount, want.potong.amount, 'potong amount')

  // what the spec typed in is what the app counted
  const trips = await props<{ counts: { total: number; done: number } }>(page, '/H2/surat-tugas?tab=all')
  expect(num(trips.counts.done)).toBe(want.counts.done)
  expect(num(trips.counts.total)).toBe(want.counts.done + want.counts.cancelled)
})
