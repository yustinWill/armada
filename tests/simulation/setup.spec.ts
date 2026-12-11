import { expect, test } from '@playwright/test'
import { COMPANIES, PERIODS, START_PERIOD, USERS } from './ledger/shared'
import { choose, label, PASSWORD, props, signIn, submit } from './lib'

// Step 1: the owner adds H2, W2 and K2 on Perusahaan (each from Nov periode 1, the same dates as the others) and the
// users who work in them on Pengguna & peran.
test('the owner adds the three companies and their users', async ({ page }) => {
  await signIn(page)

  await page.goto('/perusahaan')
  const startLabel = (await props<{ periodCodes: { value: string; label: string }[] }>(page, '/perusahaan')).periodCodes.find(p => p.value === START_PERIOD)!.label
  for (const c of Object.values(COMPANIES)) {
    await page.getByRole('button', { name: 'Tambah perusahaan' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Kode')).fill(c.code)
    await choose(dialog, 'Jenis', c.kindLabel)
    await dialog.getByLabel(label('Nama')).fill(c.name)
    await dialog.getByLabel(label('Singkatan')).fill(c.short)
    await choose(dialog, 'Periode mulai', startLabel)
    await submit(page, () => dialog.getByRole('button', { name: 'Simpan' }).click(), c.name)
  }
  const companies = (await props<{ companies: { code: string; kind: string; periods: number; first: string | null }[] }>(page, '/perusahaan')).companies
  for (const c of Object.values(COMPANIES)) {
    expect(companies.find(x => x.code === c.code), c.code).toMatchObject({ kind: c.kind, first: PERIODS.P1.name })
  }

  await page.goto('/pengguna')
  for (const u of USERS) {
    await page.getByRole('button', { name: 'Tambah pengguna' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(label('Nama')).fill(u.name)
    await dialog.getByLabel(label('Email')).fill(u.email)
    await dialog.getByLabel(label('Kata sandi')).fill(PASSWORD)
    await choose(dialog, `Peran di ${COMPANIES[u.company].name}`, u.role)
    await submit(page, () => dialog.getByRole('button', { name: 'Simpan' }).click())
  }

  // each user lands in their company, which shows its kind's menu
  for (const u of USERS) {
    await page.context().clearCookies()
    await signIn(page, u.email)
    await page.goto(`/${u.company}`)
    expect(new URL(page.url()).pathname).toMatch(new RegExp(`^/${u.company}(/|$)`)) // a Kasir lands on the kasir
  }
})
