import { expect, type Page, test } from '@playwright/test'

// Every menu page, and the first record each list links to, as every role (user, 2026-12-01: test each module): no
// script error, no failed request, and a Panduan on each. WALK_SHOTS=<dir> also saves a full-page screenshot of each,
// for the design review.
const ROLES = ['owner', 'akuntan', 'hauling', 'bengkel', 'kantin', 'admin.hauling', 'kasir']
const shots = process.env.WALK_SHOTS

async function signIn(page: Page, who: string) {
  await page.goto('/masuk')
  await page.getByLabel('Email').fill(`${who}@armada.test`)
  await page.getByLabel('Kata sandi').fill('password')
  await page.getByRole('button', { name: 'Masuk' }).click()
  await page.waitForURL(u => !u.pathname.startsWith('/masuk'))
}

for (const who of ROLES) {
  test(`every page as ${who}`, async ({ page }) => {
    test.setTimeout(600_000)
    const problems: string[] = []
    let at = ''
    page.on('pageerror', e => problems.push(`${at}: ${e.message}`))
    // a failed load is reported with its URL below, not as the console's bare "Failed to load resource"
    page.on('console', m => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && problems.push(`${at}: ${m.text()}`))
    page.on('response', r => r.status() >= 400 && problems.push(`${at}: ${r.status()} ${r.request().method()} ${r.url()}`))

    await signIn(page, who)
    const seen = new Set<string>()
    const visit = async (url: string) => {
      const path = new URL(url).pathname + new URL(url).search
      if (seen.has(path)) return
      seen.add(path)
      at = path
      const res = await page.goto(url)
      if (!res || res.status() >= 400) return problems.push(`${path}: HTTP ${res?.status()}`)
      await page.waitForLoadState('networkidle')
      if (!(await page.getByRole('button', { name: 'Panduan halaman ini' }).count())) problems.push(`${path}: no Panduan`)
      if (shots) await page.screenshot({ path: `${shots}/${who}${path.replace(/[/?=&]+/g, '_')}.png`, fullPage: true })
    }

    // every company the user may open (the switch's list), then the owner's pages; a full load, since an Inertia visit
    // leaves the page data of the sign-in page in the document
    await page.reload()
    const companies = await page.evaluate(() => JSON.parse(document.querySelector('script[data-page]')!.textContent!).props.companies as { code: string }[])
    for (const start of [...companies.map(c => `/${c.code}`), '/pemilik']) {
      // a role kept out of a company gets 403/404 here, as it should: only what it can open is walked
      const res = await page.request.get(start, { maxRedirects: 0 })
      if (res.status() >= 400) continue
      await page.goto(start)
      const menu = await page.locator('aside a[href]').evaluateAll(as => as.map(a => (a as HTMLAnchorElement).href))
      for (const url of [page.url(), ...menu]) {
        await visit(url)
        // the first record the list opens: its detail page (a number or name link into the same area)
        const base = new URL(url).pathname
        const detail = await page.locator('main table a[href]').evaluateAll((as, base) => as.map(a => (a as HTMLAnchorElement).href)
          .find(h => { const p = new URL(h).pathname; return p.startsWith(base + '/') && /\/\d+$/.test(p) }), base)
        if (detail) await visit(detail)
      }
    }

    expect(seen.size).toBeGreaterThan(0)
    expect(problems).toEqual([])
  })
}
