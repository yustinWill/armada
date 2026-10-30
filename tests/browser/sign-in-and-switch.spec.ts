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

  for (const [tab, code] of [['Bengkel', 'WS'], ['Kantin', 'KT'], ['Hauling', 'HL']]) {
    await page.getByRole('tab', { name: tab }).click()
    await expect(page).toHaveURL(new RegExp(`/${code}$`))
    await expect(page.getByRole('heading', { name: 'Dasbor' })).toBeVisible()
    const hrefs = await page.locator('main a[href^="http"], header nav a[href^="http"]').evaluateAll(as => as.map(a => a.getAttribute('href')))
    const companyLinks = hrefs.filter(h => /\/(HL|WS|KT)(\/|$|\?)/.test(h ?? ''))
    expect(companyLinks.length).toBeGreaterThan(0)
    expect(companyLinks.filter(h => !h!.includes(`/${code}`))).toEqual([])
  }

  await page.getByRole('tab', { name: 'Semua' }).click()
  await expect(page).toHaveURL(/\/pemilik$/)
  await expect(page.getByRole('heading', { name: 'Ringkasan' })).toBeVisible()

  expect(errors).toEqual([])
})
