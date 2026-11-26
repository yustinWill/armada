# CLAUDE.md: armada

armada runs one owner's three companies: **HL** hauling (pit-to-port trucks), **WS** Bengkel WSTA (spare parts + service, mechanic commission) and **KT** kantin (staff canteen, often paid by deduction from pay). The spec, decisions and open questions are in `docs/SPEC.md`. It is a separate app from riyo; riyo's *logic* is copied where useful, never its tables or pages.

## Stack
- Laravel 13, PHP 8.3+, **Inertia 3 + React 19 + shadcn/ui** (user, 2026-10-30, chose it over a restyled Filament and Tabler in a design comparison; `design/` on branch `proto/compare`). Filament, which built the first prototype, was removed once every page had moved.
  - Front end: TypeScript, Tailwind 4, shadcn/ui in the `base-nova` style (Base UI, not Radix: triggers take `render={<Button/>}`, not `asChild`), lucide icons, recharts, sonner toasts, Ziggy `route()`.
  - Build with Node 22+ (`npm ci && npm run build`); npm 10 on Node 20 crashes resolving the tree.
- sqlite locally and in tests (`database/database.sqlite`, tests use `:memory:`). Production will be MySQL 8: keep SQL portable (window functions are fine on both).
- Bahasa only: `config/app.php` hard-codes `locale => 'id'` and `Asia/Jakarta`; validation messages are in `lang/id/validation.php`.

## Run
```bash
composer install && cp .env.example .env && php artisan key:generate
npm ci && npm run build           # the React front end (public/build is not committed); `npm run dev` while editing
touch database/database.sqlite && php artisan migrate:fresh --seed
php artisan serve --port=8091     # http://127.0.0.1:8091 -> /masuk -> /{company}
php artisan test                  # incl. tests/Feature/Ui/AllPagesTest (every page, every company)
npx tsc --noEmit                  # type-check the front end
npm run test:browser              # Playwright: sign in and switch company in a real browser (own db, port 8099; needs npm run build; once: npx playwright install chromium)
```
Logins are `BaseSeeder::LOGINS` (password `password`), one per role: `owner@` (Pemilik), `akuntan@` (Akuntan), `hauling@`, `bengkel@`, `kantin@` (Kepala of their company), `admin.hauling@` (Admin), `kasir@` (Kasir), all `@armada.test`. A new password (account menu → Ganti kata sandi, or the owner at `/pengguna`) or `is_active` turned off deletes that user's other `sessions` rows and cycles `remember_token` (`User::booted`), so keep sessions in the database; a Nonaktif user can't sign in and is left out of Masuk sebagai.

## Pages
- **Company in the URL:** `routes/web.php` wraps every company page in `/{company:code}` with `UseCompany` (404 for a company the user may not open; binds it as `Company::CURRENT`; sets the URL default so `route('x')` needs no company) and `AuthorizeRoute` (the role check below). `UseCompany` runs **before** route-model binding (`bootstrap/app.php`), so `{trip}` is looked up within the company and another company's id is a 404.
- **One company per kind** (user, 2026-11-11: build it when a second one is real): the code is the kind (`Company::HAULING/WORKSHOP/KANTIN`, `Company::KINDS` for labels), in about 63 places (menus, `Access::AREAS`, `Owner\Figures`, `WorkshopBilling`, imports). A second Kantin/Hauling/Bengkel needs a `kind` column, those checks moved to it, Bengkel billing the truck's own Hauling company, and Semua totals with a subtotal per kind. The company switch (`CompanySwitcher` in app-layout) already groups by kind.
- **Scoping is automatic:** `BelongsToCompany` adds a global scope and fills `company_id` on create while `Company::CURRENT` is bound. Cross-company code (slips netting every company's potong, the owner's figures) uses `withoutGlobalScopes()`. Validation still needs company-scoped rules: `Rule::exists('trucks', 'id')->where('company_id', $company->id)`.
- **Routes per area:** `routes/app/<area>.php` (hauling, workshop, kantin, shared), required inside the company group; names `<area>.<entity>.<action>`. An area's pages exist only for its companies (`Access::AREAS`: hauling → HL, workshop → WS, kantin → KT, shared items/purchases → WS+KT); elsewhere 404. Outside the company group: `/masuk`, `/pengguna` (owner), `/pemilik/...` (`routes/owner.php`, owner and accountant).
- **Shared props** (`HandleInertiaRequests`): `auth.user`, `companies` (the switch), `company`, `role`, `can` (abilities), `groupUrl` ("Semua"), `canManageUsers`, `nav` (`App\Support\Navigation`, filtered by role), `flash.success|error` (toasts). A page prop must not reuse one of these names: it would replace the shared one (the owner pages' per-company figures are `perCompany` for that reason).
- **Building blocks** (`resources/js/`): `layouts/app-layout.tsx` (top bar with company switch; menu in a left sidebar from `App\Support\Navigation`, page marked from the URL, hide toggle kept per browser; a new menu label needs its icon in `ICONS`; title, actions), `components/data-table.tsx` + `App\Support\TableQuery` (server search/sort/paging via the query string), `components/pick.tsx` (searchable `[CODE] Name` combobox), `components/field.tsx` (label linked to its control + error), `components/confirm.tsx`, `components/payment-list.tsx` (a bill's instalments, each deletable after a confirm), `lib/format.ts` (`rp`, `jt`, `num`, `pct`, `today`), `lib/can.ts` (`useCan()`).
- **A chart explains its numbers by a click** (user, 2026-11-26): a click on a bar, row or cell opens the page that breaks that exact number down, for that period or truck (`TrendChart` takes `href(periodCode)` → Laba Rugi of that period; `TruckBoard` → the truck's story). Never a click that only re-filters the same page, and no unlabelled mini-charts inside KPI tiles. The panel's ⓘ says where a click goes.
- **A new page:** a controller in `app/Http/Controllers/<Area>/` rendering `pages/<area>/<entity>/index.tsx`; inline `$request->validate()` with Bahasa attribute names; actions `back()->with('success', '…')`; business rules stay in the models/services (e.g. `Trip::issue`, `FuelClaim::record`); add the route to `Navigation`; hide actions the role can't use (`can('entry')`…); a test in `tests/Feature/Ui/` using `assertInertia`. `pages/hauling/trips/index.tsx` is the reference (table, tabs, create/edit dialog, a small action dialog, confirm).
- **Go-live import, once** (spec §7; user, 2026-10-30: not a feature after go-live, so no page): `php artisan golive:import-items <lark.xlsx|csv> --company=WS|KT [--date=] [--apply]` is a dry run listing every row's errors and warnings unless `--apply`, and refuses to write a file with errors. `App\Support\Spreadsheet` reads the first sheet of an .xlsx (or a , / ; CSV) with no library; `App\Services\ItemImport` (`check()` writes nothing, `apply()`, codes matched trimmed, upper-case, without spaces) is the pattern for the other go-live loads.
- **Opening balances:** a work order, purchase or kantin sale with `source` = `lark` is what Lark left open (`golive:import-lark-opening`, `App\Services\LarkOpening`, `docs/golive/LARK_BENGKEL_KANTIN.md`): no lines, no stock, can't be edited, and its total is what was left. Piutang, Hutang and Siapa Berutang include it; a sales, profit or commission figure must add `whereNull('source')`.
- **Every payment can be taken back** (user, 2026-11-13): an instalment is deleted (Piutang, Hutang, Tagihan), a paid mark undone (`batal-bayar`: slips, settlements, commissions, payroll), a kantin pelunasan undone (`batal-lunas`, from Siapa Berutang's last 30 days). A new payment needs its undo; the period lock and Riwayat Perubahan cover it through the model.
- `app.tsx` sets Ziggy's `company` default from each page right before it renders: Inertia changes pages without reloading, and the default written by the first full load (e.g. `/masuk`, no company) would otherwise break or misdirect every `route()` call.

## Roles (`App\Support\Access`, fixed in code; user, 2026-10-30)
- **Pemilik** (`users.is_owner`): every company, everything. **Akuntan** (`users.is_accountant`): every company, view + period + payments + reports. Per company (`company_user.role`): **Kepala** (approve, period, payments, masters, reports), **Admin** (entry, kasir, reports), **Kasir** (kasir only).
- Every company route maps to one ability by route name (`Access::READS`/`WRITES`); a GET defaults to `view`, a write to `entry`, so a new route is safe by default. `RolesTest` fails on a route whose ability is unknown.
- A refusal is a toast on a form post and the `error` page on a visit (`bootstrap/app.php`). The front end hides what the role can't do (`useCan`); the server enforces it either way.

## Who owns which files
When work runs in parallel sessions, each area works only in its own paths, so branches merge without conflicts:

| Owner | Paths |
|---|---|
| base | `app/Models/*.php` (top level), `app/Models/Concerns/`, `app/Services/{Stock,Numbers,WorkshopBilling}.php`, `app/Http/Middleware/`, `app/Support/`, `routes/web.php`, `resources/js/{app.tsx,layouts,components,lib,types}`, `resources/css/`, `lang/`, `app/Providers/`, `database/migrations/*_core_*`, `database/seeders/{Base,Database}Seeder.php`, `sample.json` |
| hauling | `app/Models/Hauling/`, `app/Services/Hauling/`, `app/Http/Controllers/Hauling/`, `routes/app/hauling.php`, `resources/js/pages/hauling/`, `database/migrations/*_hauling_*`, `database/seeders/Hauling*Seeder.php`, `tests/Feature/Hauling/`, `tests/Feature/Ui/Hauling*` |
| workshop, kantin, shared | the same with `Workshop`, `Kantin`, `Shared` |
| owner | `app/Http/Controllers/Owner/`, `app/Services/Owner/`, `routes/owner.php`, `resources/js/pages/owner/`, `tests/Feature/Ui/Owner*` |

`DatabaseSeeder` calls `HaulingSeeder`, `WorkshopSeeder`, `KantinSeeder`, `OwnerSeeder` and `HaulingCloseSeeder` (last) when they exist. Need a change in a base file? Note it in your hand-over instead of editing it; adding your entries to `App\Support\Navigation` is the exception.

## Rules
- Models: `#[Unguarded]`, `use BelongsToCompany` when the table has `company_id`, Bahasa option lists as `const` arrays (`Item::KINDS`).
- **Date-only columns cast to `App\Casts\Day`**, never `'date'`: Eloquent's `date` cast stores `2026-09-05 00:00:00` on sqlite, so `where('date', '<=', '2026-09-05')` skips that day. Pass `->toDateString()`, not a Carbon, to `whereBetween`/`where` on them.
- A relation built from `$this->id` is empty when eager-loaded; use an attribute instead (`Slip::settled_deductions`).
- **Pickers and lists read `[CODE] Name`**: the models' `label` attribute, never `CODE - Name`.
- Stock moves only through `App\Services\Stock::post()` / `unpost()`. Moving-average HPP: an out-movement is costed at the average up to its date. Services carry no stock.
- Document numbers: `Numbers::next(Model::class, $companyId, 'PREFIX', $date)` → `PB-2610-0001`, drawn when the record is created.
- A sale paid **potong** (workshop jobs, fuel overruns) writes a `Deduction` row (the contact owes the company); the contact's next slip, settlement or commission nets every open row dated up to its period's end.
- **Kantin is cash or kredit only** (user, 2026-10-30). Kantin kredit becomes potong only at a pay run, per person the maker ticks (`App\Services\Kantin\Debts`: the pay run's dialog lists the people from `Debts::people`, `include()` writes their rows just before the run nets them).
- A workshop job on a hauling truck bills Hauling as that truck's `workshop` expense (`WorkshopBilling`); a partner bears it through truck profit in the settlement, never as a separate potong.
- **Biaya Operasional** (`App\Models\Shared\OperatingCost`, Bengkel and Kantin only, user 2026-11-11): running costs (listrik, sewa, …) recorded by Kepala or Akuntan; `Owner\Figures::pnl` adds one beban line per kind, and Kantin's Laba Rugi subtracts them for laba bersih. Hauling's costs stay per truck (Biaya Lain). The owner P&L matches rows across periods by label (text before " ("), not position.
- **Tanggal penguncian** (`companies.locked_until`, set by Akuntan or Pemilik on the Periode page): a model with `use LockedByDate` refuses (409 toast) any create, save or delete dated on or before it, or a move across it; only `paid_at`/`settled_at`/`settled_by` may still change (paying or settling an old record today). A new dated model gets the trait (`PeriodLockTest` lists them all); a period's document dates by its period's end, an open work order (no `date`) is never locked. A bulk query update or delete skips it, so guard the parent first.
- **Riwayat perubahan** (`App\Models\ChangeLog`, `/pemilik/riwayat` for Pemilik and Akuntan): `AppServiceProvider` logs every create, change and delete by a signed-in user on an `App\Models` record (hidden attributes left out; derived rows in `ChangeLog::SKIP`). No user (imports, seeders, scheduler) = no row. A new model shows its class name there until it gets a Bahasa name in `OwnerController::TYPES`.
- **A business date is the WITA day** for everyone: `BusinessTime::today()` on the server (validation rules too), `today()` from `lib/format` in the browser; never `new Date()`, `today()` or `now()->toDateString()` for a date. Instants stay UTC and show in the viewer's zone.
- Lazy loading throws outside production (`AppServiceProvider`): eager-load relations on detail pages.
- Tests: seed inside the test (`$this->seed(...)` in `setUp` or the test body), not with the `$seed` property, or the rows leak into the next test. A request leaves `Company::CURRENT` bound for the rest of that test, so create records before visiting another company's URL. Test users need a role (`attach($company, ['role' => 'kepala'])`) for anything beyond entry.

## Reference
- `mock/` is the earlier static mock (2026-10-29). Its screens and numbers are the reference, notably `Mock.calc.truckPL` in `mock/assets/app.js` (truck P&L) and each perspective's `local.js`. Serve it with `cd mock && python3 -m http.server 8090`.
- `database/seeders/sample.json` is the anonymized Lark sample, the same data as `mock/assets/data.js`. `BaseSeeder::rows($cols, $rows)` turns its compact rows into arrays.
