import { expect, test } from '@playwright/test'

// The regression of 2026-10-30: after signing in (no full reload) the dashboard stayed blank, and after switching
// company the links kept the previous company. Pages render, and every link follows the company on screen.
test('sign in, then switch between companies and the owner pages', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))

  await page.goto('/masuk')
  await page.getByLabel('Email').fill('owner@armada.test')
  await page.getByLabel('Kata sandi').fill('password')
  await page.getByRole('button', { name: 'Masuk' }).click()

  await expect(page).toHaveURL(/\/HL$/)
  await expect(page.getByRole('heading', { name: 'Dasbor' })).toBeVisible()

  // the company switch is a drop-down grouped by kind: open it, pick the company
  const pick = async (name: string) => {
    await page.getByRole('button', { name: /^Perusahaan:/ }).click()
    await page.getByRole('menuitem', { name: new RegExp(`^${name}`) }).click()
  }
  for (const [name, code] of [['Bengkel WSTA', 'WS'], ['Kantin', 'KT'], ['Armada Hauling', 'HL']]) {
    await pick(name)
    await expect(page).toHaveURL(new RegExp(`/${code}$`))
    await expect(page.getByRole('heading', { name: 'Dasbor' })).toBeVisible()
    const hrefs = await page.locator('main a[href^="http"], aside nav a[href^="http"]').evaluateAll(as => as.map(a => a.getAttribute('href')))
    const companyLinks = hrefs.filter(h => /\/(HL|WS|KT)(\/|$|\?)/.test(h ?? ''))
    expect(companyLinks.length).toBeGreaterThan(0)
    expect(companyLinks.filter(h => !h!.includes(`/${code}`))).toEqual([])
  }

  await pick('Semua perusahaan')
  await expect(page).toHaveURL(/\/pemilik$/)
  await expect(page.getByRole('heading', { name: 'Ringkasan' })).toBeVisible()

  expect(errors).toEqual([])
})
