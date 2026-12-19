import { defineConfig } from '@playwright/test'

// The November simulation (npm run simulate; user, 2026-12-11): three new companies (H2, W2, K2) get a month of work typed in
// through the UI, then check.spec ties every report to tests/simulation/ledger. Its own sample database and port, one worker,
// each step depending on the one before. Needs a built front end (npm run build).
//   SIM_DB=<file> SIM_PORT=<n>  another database and port (two runs side by side)
//   SIM_KEEP=1                  keep the database as it is (rerun one step with --project=<name> --no-deps)
//   SIM_URL=<url>               run against a server already up (staging; user, 2026-12-19): no local server, no fresh
//                               database, and sign-in goes through the dev-login switch (signIn in lib.ts)
const db = process.env.SIM_DB || 'database/simulation.sqlite'
const port = Number(process.env.SIM_PORT || 8098)
const url = process.env.SIM_URL
const fresh = process.env.SIM_KEEP ? '' : `touch ${db} && DB_DATABASE="$PWD/${db}" php artisan migrate:fresh --seed --force --quiet && `
// setup makes the companies, users, people and H2's trucks; each company's month needs only that; close needs all three
const after: Record<string, string[]> = { setup: [], h2: ['setup'], w2: ['setup'], k2: ['setup'], close: ['h2', 'w2', 'k2'], check: ['close'] }

export default defineConfig({
  testDir: 'tests/simulation',
  workers: 1,
  timeout: 1_800_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: { baseURL: url || `http://127.0.0.1:${port}`, channel: process.env.PW_CHANNEL || undefined, actionTimeout: 15_000, trace: 'retain-on-failure' },
  projects: Object.entries(after).map(([name, dependencies]) => ({ name, testMatch: `${name}.spec.ts`, dependencies })),
  webServer: url ? undefined : {
    command: `${fresh}DEV_LOGIN=false PHP_CLI_SERVER_WORKERS=4 DB_DATABASE="$PWD/${db}" php artisan serve --port=${port}`,
    url: `http://127.0.0.1:${port}/masuk`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
