# CLAUDE.md: armada

armada runs one owner's three companies: **HL** hauling (pit-to-port trucks), **WS** Bengkel WSTA (spare parts + service, mechanic commission) and **KT** kantin (staff canteen, often paid by deduction from pay). The spec, decisions and open questions are in `docs/SPEC.md`. It is a separate app from riyo; riyo's *logic* is copied where useful, never its tables or pages.

## Stack
- Laravel 13, PHP 8.3+. **The UI is moving from Filament 5 to Inertia 3 + React 19 + shadcn/ui** (user, 2026-10-30, after a design comparison; `design/` on branch `proto/compare`).
  - New pages: `/{HL|WS|KT}/...` (Inertia, `resources/js/`). Old pages: Filament at `/app/{HL|WS|KT}/...` and `/owner`, until each moves; then Filament is removed.
  - Front end: TypeScript, Tailwind 4, shadcn/ui in the `base-nova` style (Base UI, not Radix: triggers take `render={<Button/>}`, not `asChild`), lucide icons, recharts, sonner toasts, Ziggy `route()`.
  - Build with Node 22+ (`npm ci && npm run build`); npm 10 on Node 20 crashes resolving the tree.
- sqlite locally and in tests (`database/database.sqlite`, tests use `:memory:`). Production will be MySQL 8: keep SQL portable (window functions are fine on both).
- Bahasa only: `config/app.php` hard-codes `locale => 'id'` and `Asia/Jakarta`.

## Run
```bash
composer install && cp .env.example .env && php artisan key:generate
npm ci && npm run build           # the React front end (public/build is not committed); `npm run dev` while editing
touch database/database.sqlite && php artisan migrate:fresh --seed
php artisan serve --port=8091     # http://127.0.0.1:8091 -> /masuk -> /{company}
php artisan test                  # incl. PanelSmokeTest (every old Filament page) and tests/Feature/Ui (new pages)
npx tsc --noEmit                  # type-check the front end
```
Logins are `BaseSeeder::LOGINS` (password `password`): `owner@armada.test` (all companies), `hauling@`, `bengkel@`, `kantin@armada.test` (their own company).

## New UI (Inertia + shadcn)
- **Company in the URL:** `routes/web.php` wraps every page in `/{company:code}` with `UseCompany`, which 404s a company the user may not open, binds it as `Company::CURRENT`, and sets the URL default (so `route('x')` needs no company). It runs **before** route-model binding (`bootstrap/app.php`), so `{trip}` is looked up within the company and another company's id is a 404.
- **Scoping is automatic:** `BelongsToCompany` adds a global scope and fills `company_id` on create while `Company::CURRENT` is bound. Cross-company code (slips netting every company's potong, the owner's figures) uses `withoutGlobalScopes()`. Validation still needs company-scoped rules: `Rule::exists('trucks', 'id')->where('company_id', $company->id)`.
- **Routes per area:** `routes/app/<area>.php`, required inside the company group; names `<area>.<entity>.<action>`.
- **Shared props** (`HandleInertiaRequests`): `auth.user`, `companies`, `company`, `nav` (`App\Support\Navigation`: an item whose route exists links to the new page, otherwise to its old `/app/...` page), `flash.success|error` (shown as toasts by `AppLayout`).
- **Building blocks** (`resources/js/`): `layouts/app-layout.tsx` (top bar, title, actions; `active` = menu group), `components/data-table.tsx` + `App\Support\TableQuery` (server search/sort/paging via the query string), `components/pick.tsx` (searchable `[CODE] Name` combobox), `components/field.tsx` (label + error), `lib/format.ts` (`rp`, `jt`, `num`, `pct`, `today`).
- **Moving a page:** a controller in `app/Http/Controllers/<Area>/` rendering `pages/<area>/<entity>/index.tsx`; inline `$request->validate()` with Bahasa attribute names; actions `back()->with('success', '…')`; business rules stay in the models/services (e.g. `Trip::issue`); add the route name to `Navigation`; a test in `tests/Feature/Ui/` using `assertInertia`. `pages/hauling/trips/index.tsx` is the reference (table, tabs, create/edit dialog, a small action dialog, confirm).

## Old UI (Filament, until each page moves)
- **`/app/{HL|WS|KT}`**: `AppPanelProvider`, Filament tenancy on `Company` (slug = `code`). Records are scoped and get `company_id` on create through their `company()` relation (`App\Models\Concerns\BelongsToCompany`). Nothing needs to be listed on `Company`.
- **`/owner`**: `OwnerPanelProvider`, no tenant, reads every company. Only `is_owner` users.
- Both take their look from `App\Providers\Filament\Brand`. Discovery is recursive, so a new resource, page or widget file needs no registration.

## Who owns which files
The base (branch `proto/base`) owns the shared parts. Each perspective works only in its own paths, so branches merge without conflicts:

| Owner | Paths |
|---|---|
| base | `app/Models/*.php` (top level), `app/Models/Concerns/`, `app/Services/{Stock,Numbers}.php`, `app/Http/Middleware/`, `app/Support/`, `routes/web.php`, `resources/js/{app.tsx,layouts,components,lib,types}`, `resources/css/`, `app/Filament/App/Resources/Shared/`, `app/Filament/Concerns/`, `app/Providers/`, `database/migrations/*_core_*`, `database/seeders/{Base,Database}Seeder.php`, `sample.json` |
| hauling | `app/Models/Hauling/`, `app/Services/Hauling/`, `app/Http/Controllers/Hauling/`, `routes/app/hauling.php`, `resources/js/pages/hauling/`, `app/Filament/App/{Resources,Pages,Widgets}/Hauling/`, `resources/views/filament/hauling/`, `database/migrations/*_hauling_*`, `database/seeders/HaulingSeeder.php`, `tests/Feature/Hauling/`, `tests/Feature/Ui/Hauling*` |
| workshop | the same with `Workshop` |
| kantin | the same with `Kantin` |
| owner | `app/Filament/Owner/`, `resources/views/filament/owner/`, `database/seeders/OwnerSeeder.php`, `tests/Feature/Owner/` |

`DatabaseSeeder` already calls `HaulingSeeder`, `WorkshopSeeder`, `KantinSeeder` and `OwnerSeeder` when they exist. Need a change in a base file? Note it in your hand-over instead of editing it.

## Rules
- **Filament injects closure arguments by name**: `$query`, `$record`, `$state`, `$get`, `$set`, `$data`, `$livewire`. A closure that takes `Builder $q` gets an empty builder from the container, not the table's query.
- Visibility per company: `use ForCompanies; protected static array $companies = [Company::WORKSHOP];` on a resource or page.
- Models: `#[Unguarded]`, `use BelongsToCompany` when the table has `company_id`, Bahasa option lists as `const` arrays (`Item::KINDS`).
- **Date-only columns cast to `App\Casts\Day`**, never `'date'`: Eloquent's `date` cast stores `2026-09-05 00:00:00` on sqlite, so `where('date', '<=', '2026-09-05')` skips that day. Pass `->toDateString()`, not a Carbon, to `whereBetween`/`where` on them.
- A column must not share a name with a relation (`trips` count vs `trips()`): Filament reads the column.
- **Pickers and lists read `[CODE] Name`**: the models' `label` attribute (`getOptionLabelFromRecordUsing(fn ($record) => $record->label)`), never `CODE - Name`.
- Money `->money('IDR', locale: 'id')`. Dates `->date('j M Y')`.
- Stock moves only through `App\Services\Stock::post()` / `unpost()`. Moving-average HPP: an out-movement is costed at the average up to its date. Services carry no stock.
- Document numbers: `Numbers::next(Model::class, $companyId, 'PREFIX', $date)` → `PB-2610-0001`, drawn in the create page's `mutateFormDataBeforeCreate`.
- A sale paid **potong** writes a `Deduction` row (the contact owes the company); the contact's next slip or settlement nets and stamps every open row.
- Lazy loading throws outside production (`AppServiceProvider`): eager-load relations on view pages (see `ViewPurchase::resolveRecord`).
- Simple masters use `--simple` resources (add and edit in a modal); never navigate away mid-entry.
- Screen tests: `Livewire::test(ManageX::class)->callAction('create', data: [...])` and `->callTableAction('name', $record, data: [...])`. Dashboard widgets load lazily, so `PanelSmokeTest` doesn't render them: open the dashboard in a browser.
- Tests: seed inside the test (`$this->seed(...)` in `setUp` or the test body), not with the `$seed` property, or the rows leak into the next test. A Livewire page test needs `Filament::setTenant($company)` and `Filament::getCurrentPanel()->bootTenancy()`.

## Reference
- `mock/` is the earlier static mock (2026-10-29). Its screens and numbers are the reference, notably `Mock.calc.truckPL` in `mock/assets/app.js` (truck P&L) and each perspective's `local.js`. Serve it with `cd mock && python3 -m http.server 8090`.
- `database/seeders/sample.json` is the anonymized Lark sample, the same data as `mock/assets/data.js`. `BaseSeeder::rows($cols, $rows)` turns its compact rows into arrays.
