import { expect, test } from '@playwright/test'

// Go-live rehearsal, 2026-11-10: a form's date defaulted to the device's day, the server files entries under the WITA
// day (BusinessTime). At 23:30 WIB it is already 00:30 WITA tomorrow, so a WIB laptop must default to tomorrow.
test.use({ timezoneId: 'Asia/Jakarta' })

test('a form on a WIB device defaults to the WITA business day', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-10T16:30:00Z')) // 23:30 WIB, 00:30 WITA on 11 Nov
  await page.goto('/masuk')
  await page.getByLabel('Email').fill('hauling@armada.test')
  await page.getByLabel('Kata sandi').fill('password')
  await page.getByRole('button', { name: 'Masuk' }).click()
  await expect(page).toHaveURL(/\/HL$/)

  await page.goto('/HL/biaya')
  await page.getByRole('button', { name: /Catat biaya/ }).click()
  await expect(page.getByRole('dialog').getByLabel('Tanggal')).toHaveValue('2026-11-11')
})
