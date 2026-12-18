import { expect, type Page, test } from '@playwright/test'
import { expectedClose, INVOICE_PAYMENTS, LOCK_UNTIL } from './ledger/close'
import { CUSTOMERS, DRIVERS, MECHANICS, PARTNER, PERIODS, STAFF } from './ledger/shared'
import { choose, label, props, signIn, submit } from './lib'

// Closing November as the owner, period by period: H2's slips (with the kantin kredit), the partner's settlement and the
// invoices; W2's commissions; payroll in every new company in the month's last period; then P1 is locked. Each document
// is read back and must match ledger/close.ts.
test.describe.configure({ mode: 'serial' })
test.use({ timezoneId: 'Asia/Makassar' })

const want = expectedClose()
const P = ['P1', 'P2'] as const
const nameOf = (code: string) => [...DRIVERS, ...STAFF, ...MECHANICS, PARTNER, ...CUSTOMERS].find(c => c.code === code)!.name
const money = (actual: number, expected: number, what: string) => expect(actual, what).toBeCloseTo(expected, 0)

/** A "Buat … periode" dialog: pick the period, tick every kantin debtor it lists, Buat. */
async function runPeriod(page: Page, url: string, button: string, period: string, kantin = false) {
  await page.goto(url)
  // the dialog reloads who owes the kantin when it opens and again for the chosen period: wait for each
  const reload = () => kantin && page.waitForResponse(r => r.url().includes('kantin_period'))
  const opened = reload()
  await page.getByRole('button', { name: button }).click()
  if (opened) await opened
  const dialog = page.getByRole('dialog')
  const chosen = reload()
  await choose(dialog, 'Periode', new RegExp(`^${period} ·`))
  if (chosen) await chosen
  const all = dialog.getByRole('button', { name: 'Centang semua' })
  if (await all.isVisible().catch(() => false)) await all.click()
  await submit(page, () => dialog.getByRole('button', { name: 'Buat', exact: true }).click())
}

/** Tandai dibayar on the row naming `who`, then confirm. */
async function markPaid(page: Page, who: string) {
  await page.getByRole('row', { name: new RegExp(who) }).getByRole('button', { name: 'Tandai dibayar' }).click()
  await submit(page, () => page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: 'Ya, dibayar' }).click())
}

async function periodIds(page: Page, url: string): Promise<Record<string, string>> {
  const { choices } = await props<{ choices: { id: string; from: string }[] }>(page, url)
  return Object.fromEntries(P.map(p => [p, choices.find(c => c.from === PERIODS[p].from)!.id]))
}

test('H2: slips with the kantin kredit, the partner settlement, invoices and their payments', async ({ page }) => {
  await signIn(page)
  for (const p of P) {
    await runPeriod(page, '/H2/slip-sopir', 'Buat slip periode', PERIODS[p].name, true)
    await runPeriod(page, '/H2/settlement-mitra', 'Buat settlement periode', PERIODS[p].name, true)
    await runPeriod(page, '/H2/tagihan', 'Buat tagihan periode', PERIODS[p].name)
  }

  // every slip, as ledger/close.ts works it out
  const ids = await periodIds(page, '/H2/slip-sopir')
  for (const p of P) {
    const slips = (await props<{ slips: { data: any[] } }>(page, `/H2/slip-sopir?period=${ids[p]}&per_page=100`)).slips.data
    expect(slips.length, `${p} slips`).toBe(Object.keys(want.slips[p]).length)
    for (const [driver, s] of Object.entries(want.slips[p])) {
      const row = slips.find(r => r.driver.includes(driver))
      expect(row, `${p} slip ${driver}`).toBeTruthy()
      expect(row.trips, `${p} ${driver} trips`).toBe(s.trips)
      for (const k of ['wages', 'advances', 'deductions', 'net'] as const) money(row[k], s[k], `${p} ${driver} ${k}`)
    }
  }

  const settlements = (await props<{ settlements: { data: any[] } }>(page, '/H2/settlement-mitra?view=all')).settlements.data
  for (const p of P) {
    const row = settlements.find(r => r.period === PERIODS[p].name)
    expect(row, `${p} settlement`).toBeTruthy()
    for (const k of ['profit', 'carried', 'dp', 'deductions', 'net'] as const) money(row[k], want.settlements[p][k], `${p} settlement ${k}`)
  }

  // invoices, then the payments (Catat pembayaran on the invoice page)
  const invoices = async () => (await props<{ invoices: { data: any[] } }>(page, '/H2/tagihan?status=all&per_page=100')).invoices.data
  for (const pay of INVOICE_PAYMENTS) {
    const inv = (await invoices()).find(r => r.period === PERIODS[pay.period].name && r.customer === nameOf(pay.customer))
    await page.goto(`/H2/tagihan/${inv.id}`)
    await page.getByRole('button', { name: 'Catat pembayaran' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Tanggal')).fill(pay.date)
    if (pay.part === 'half') await dialog.getByLabel(label('Jumlah (Rp)')).fill(String(Math.round(inv.amount / 2)))
    await submit(page, () => dialog.getByRole('button', { name: 'Simpan' }).click())
  }
  const rows = await invoices()
  for (const p of P) for (const [customer, i] of Object.entries(want.invoices[p])) {
    const row = rows.find(r => r.period === PERIODS[p].name && r.customer === nameOf(customer))
    expect(row, `${p} invoice ${customer}`).toBeTruthy()
    for (const k of ['amount', 'paid', 'balance'] as const) money(row[k], i[k], `${p} invoice ${customer} ${k}`)
  }

  // the money handed over: every P1 slip and the P1 settlement
  await page.goto(`/H2/slip-sopir?period=${ids.P1}`)
  for (const driver of Object.keys(want.slips.P1)) await markPaid(page, driver)
  await page.goto('/H2/settlement-mitra?view=all')
  await markPaid(page, PERIODS.P1.name)
})

test('W2: the mechanics\' commission is posted each period', async ({ page }) => {
  await signIn(page)
  const ids = await periodIds(page, '/W2/komisi')
  for (const p of P) {
    await page.goto(`/W2/komisi?period=${ids[p]}`)
    await page.getByRole('button', { name: 'Posting komisi periode' }).click()
    await submit(page, () => page.getByRole('dialog').getByRole('button', { name: /^(Ya, )?[Pp]osting$/ }).click())
    const rows = (await props<{ rows: { mechanic: string; share: number; net?: number; posted: boolean }[] }>(page, `/W2/komisi?period=${ids[p]}`)).rows
    for (const m of MECHANICS) {
      const row = rows.find(r => r.mechanic.includes(m.code))!
      expect(row.posted, `${p} ${m.code} posted`).toBe(true)
      money(row.share, want.commissions[p][m.code], `${p} ${m.code} commission`)
    }
  }
})

test('payroll is posted in H2, W2 and K2 at the month\'s end, netting the staff\'s kantin kredit', async ({ page }) => {
  await signIn(page)
  for (const company of ['H2', 'W2', 'K2']) {
    const id = (await periodIds(page, `/${company}/gaji`)).P2
    await page.goto(`/${company}/gaji?period=${id}`)
    await page.getByRole('button', { name: 'Posting gaji periode' }).click()
    const dialog = page.getByRole('dialog')
    const all = dialog.getByRole('button', { name: 'Centang semua' })
    if (await all.isVisible().catch(() => false)) await all.click()
    await submit(page, () => dialog.getByRole('button', { name: 'Ya, posting' }).click())
    const rows = (await props<{ rows: any[] }>(page, `/${company}/gaji?period=${id}`)).rows
    const staff = STAFF.filter(s => s.company === company)
    expect(rows.length, `${company} payroll rows`).toBe(staff.length)
    for (const s of staff) {
      const row = rows.find(r => r.employee.includes(s.code))
      expect(row?.posted, `${s.code} posted`).toBe(true)
      for (const k of ['base', 'deductions', 'net'] as const) money(row[k], want.payroll[s.code][k], `${s.code} ${k}`)
    }
  }
})

test('P1 is locked in every new company', async ({ page }) => {
  await signIn(page)
  for (const company of ['H2', 'W2', 'K2']) {
    await page.goto(`/${company}/periode`)
    await page.getByRole('button', { name: 'Ubah penguncian' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Kunci sampai')).fill(LOCK_UNTIL)
    await submit(page, () => dialog.getByRole('button', { name: 'Simpan' }).click())
    expect((await props<{ company: { locked_until?: string } } & Record<string, any>>(page, `/${company}/periode`)).lockedUntil, company).toBe(LOCK_UNTIL)
  }
})
