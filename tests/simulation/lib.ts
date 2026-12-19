import { expect, type Locator, type Page, type Response } from '@playwright/test'

// Helpers every simulation step shares: sign in, read a page's props, pick in a combobox, wait for the toast.

export const PASSWORD = 'password'

export async function signIn(page: Page, email = 'owner@armada.test', password = PASSWORD) {
  if (process.env.SIM_URL) return switchTo(page, email)
  await page.goto('/masuk')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Kata sandi').fill(password)
  await page.getByRole('button', { name: 'Masuk' }).click()
  await page.waitForURL(u => !u.pathname.startsWith('/masuk'))
}

/**
 * On a server with dev login on (staging), every visitor is the owner and /masuk never shows: switch to the user with the
 * account menu's toggle (POST /masuk-sebagai/{id}) instead, finding the id by email on Pengguna & peran as the owner.
 */
async function switchTo(page: Page, email: string) {
  const post = (id: number) => page.evaluate(async id => {
    const xsrf = decodeURIComponent(document.cookie.split('; ').find(c => c.startsWith('XSRF-TOKEN='))?.split('=')[1] ?? '')
    const r = await fetch(`/masuk-sebagai/${id}`, { method: 'POST', headers: { 'X-XSRF-TOKEN': xsrf }, credentials: 'same-origin' })
    if (!r.ok) throw new Error(`switch to user ${id}: ${r.status}`)
  }, id)
  let now = await props(page, '/')
  if (now.auth?.user?.email === email) return
  if (!now.auth?.user?.is_owner) { // back to the owner first: only the owner sees every user's email
    const owner = (now.devUsers as { id: number; role: string }[] | null)?.find(u => u.role === 'Pemilik')
    if (!owner) throw new Error('dev login is off on this server: SIM_URL needs it on')
    await post(owner.id)
    now = await props(page, '/')
  }
  if (now.auth?.user?.email !== email) {
    const user = (await props<{ users: { id: number; email: string }[] }>(page, '/pengguna')).users.find(u => u.email === email)
    if (!user) throw new Error(`no user ${email}`)
    await post(user.id)
  }
  await page.goto('/')
  await page.waitForLoadState('networkidle')
}

/** The Inertia props of a page, read from a full load of it: what the page shows, as numbers (for the checker). */
export async function props<T = Record<string, any>>(page: Page, url: string): Promise<T> {
  const res = await page.goto(url)
  expect(res?.status(), url).toBe(200)
  const json = await page.locator('script[data-page]').first().textContent()
  return JSON.parse(json ?? '{}').props as T
}

/** A field's label, whether or not it is required (a required one reads "Jenis *"). */
export const label = (text: string | RegExp) => typeof text === 'string' ? new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\*?$`) : text

/** A `components/pick.tsx` combobox (or any search box with options): type, then click the option that contains `text`. */
export async function pick(scope: Page | Locator, name: string | RegExp, text: string) {
  const page = 'page' in scope ? scope.page() : scope
  const box = scope.getByLabel(label(name))
  await box.click()
  await box.fill(text)
  await page.getByRole('option', { name: text }).first().click()
}

/** A shadcn Select (base-ui): open it by its label, click the option. */
export async function choose(scope: Page | Locator, name: string | RegExp, option: string | RegExp) {
  const page = 'page' in scope ? scope.page() : scope
  await scope.getByLabel(label(name)).click()
  await page.getByRole('option', { name: option, exact: typeof option === 'string' }).first().click()
}

/**
 * Do a write (a click that posts, puts or deletes through Inertia) and read what the server said back: the page after the redirect,
 * with its validation errors and flash. Throws with the errors or the error toast's text; returns the new page's props.
 * Waits for the server's answer instead of the toast, which can be missed when saves come quickly.
 */
export async function submit(page: Page, run: () => Promise<unknown>, text?: string | RegExp): Promise<Record<string, any>> {
  const seen: Response[] = []
  const keep = (r: Response) => { seen.push(r) }
  page.on('response', keep)
  try {
    await run()
    // the write itself, then (it redirects) the page it redirects to, which the browser follows
    let write: Response | undefined
    await expect.poll(() => (write = seen.find(r => r.request().method() !== 'GET' && !!r.request().headers()['x-inertia'])), { timeout: 30_000 }).toBeTruthy()
    let res = write!
    if (res.status() >= 300 && res.status() < 400) {
      const to = new URL(res.headers()['location'], res.url()).href
      let next: Response | undefined
      await expect.poll(() => (next = seen.find(r => r.request().method() === 'GET' && r.url() === to)), { timeout: 30_000 }).toBeTruthy()
      res = next!
    }
    if (res.status() >= 400) throw new Error(`not saved: HTTP ${res.status()} ${(await res.text()).slice(0, 300)}`)
    const props = (await res.json()).props ?? {}
    const errors = Object.values(props.errors ?? {}).flat()
    if (errors.length) throw new Error(`not saved: ${errors.join(' | ')}`)
    if (props.flash?.error) throw new Error(`not saved: ${props.flash.error}`)
    if (text) expect(String(props.flash?.success ?? ''), 'success message').toMatch(text)
    await page.waitForLoadState('networkidle')
    return props
  } finally {
    page.off('response', keep)
  }
}

/** A rupiah amount as typed in a field (no separators). */
export const money = (n: number) => String(Math.round(n * 100) / 100)
