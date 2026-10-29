# CLAUDE.md: armada

armada runs one owner's three companies: **HL** hauling (pit-to-port trucks), **WS** Bengkel WSTA (spare parts + service, mechanic commission) and **KT** kantin (staff canteen, often paid by deduction from pay). The spec, decisions and open questions are in `docs/SPEC.md`. It is a separate app from riyo; riyo's *logic* is copied where useful, never its tables or pages.

## Stack
- Laravel 13, **Filament 5** (Livewire 4, Tailwind; its CSS/JS are prebuilt, so no `npm` step), PHP 8.3+.
- sqlite locally and in tests (`database/database.sqlite`, tests use `:memory:`). Production will be MySQL 8: keep SQL portable (window functions are fine on both).
- Bahasa only: `config/app.php` hard-codes `locale => 'id'` and `Asia/Jakarta`.

## Run
```bash
composer install && cp .env.example .env && php artisan key:generate
touch database/database.sqlite && php artisan migrate:fresh --seed
php artisan serve --port=8091     # http://127.0.0.1:8091 -> /app
php artisan test                  # PanelSmokeTest renders every page of both panels for every company
```
Logins are `BaseSeeder::LOGINS` (password `password`): `owner@armada.test` (both panels, all companies), `hauling@`, `bengkel@`, `kantin@armada.test` (their own company in /app).

## Panels
- **`/app/{HL|WS|KT}`**: `AppPanelProvider`, Filament tenancy on `Company` (slug = `code`). Records are scoped and get `company_id` on create through their `company()` relation (`App\Models\Concerns\BelongsToCompany`). Nothing needs to be listed on `Company`.
- **`/owner`**: `OwnerPanelProvider`, no tenant, reads every company. Only `is_owner` users.
- Both take their look from `App\Providers\Filament\Brand`. Discovery is recursive, so a new resource, page or widget file needs no registration.

## Who owns which files
The base (branch `proto/base`) owns the shared parts. Each perspective works only in its own paths, so branches merge without conflicts:

| Owner | Paths |
|---|---|
| base | `app/Models/*.php` (top level), `app/Services/{Stock,Numbers}.php`, `app/Filament/App/Resources/Shared/`, `app/Filament/Concerns/`, `app/Providers/`, `database/migrations/*_core_*`, `database/seeders/{Base,Database}Seeder.php`, `sample.json` |
| hauling | `app/Models/Hauling/`, `app/Services/Hauling/`, `app/Filament/App/{Resources,Pages,Widgets}/Hauling/`, `resources/views/filament/hauling/`, `database/migrations/*_hauling_*`, `database/seeders/HaulingSeeder.php`, `tests/Feature/Hauling/` |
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
