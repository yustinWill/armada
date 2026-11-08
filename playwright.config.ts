import { defineConfig } from '@playwright/test'

// Browser tests (npm run test:browser): the app on its own sample database at :8099, built front end required
// (npm run build). They cover what the PHP tests can't: pages changing in the browser without a reload.
export default defineConfig({
  testDir: 'tests/browser',
  use: { baseURL: 'http://127.0.0.1:8099' },
  webServer: {
    command: 'touch database/e2e.sqlite && DB_DATABASE="$PWD/database/e2e.sqlite" php artisan migrate:fresh --seed --force --quiet && DEV_LOGIN=false DB_DATABASE="$PWD/database/e2e.sqlite" php artisan serve --port=8099',
    url: 'http://127.0.0.1:8099/masuk',
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
