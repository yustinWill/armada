# armada: spec (draft for approval, 2026-10-29)

`armada` is a working name. It is one web app for the three businesses of one owner group. Today they run on period-by-period Lark Base sheets that are re-keyed every half month.

| Company | Today (Lark) | What the owner needs to see |
|---|---|---|
| **Hauling** | `Houling <bulan> Periode n` | Profit, occupancy and lifetime per **truck**, per **driver** and per **route**. Whether a truck is worth keeping. Monthly P&L. Unpaid customer invoices. |
| **Workshop (WSTA)** | `Workshop <bulan> Periode n` | Spare-part stock at **average HPP** with its movement history. Mechanic occupancy, work logs and commission. Unpaid bills. |
| **Food store (Kantin)** | `Kantin <bulan> Periode n` | Stock at **average HPP** with its movement history. What each customer (staff and drivers) still owes. |

Principle: **keep it simple.** Each company sees only the screens it uses. One GL engine underneath keeps every number reconcilable, but nobody has to touch journals to do their daily work.

Behaviour and reports follow **Mekari Jurnal** wherever a matching concept exists (COA categories, P&L and balance-sheet layout, aged receivables and payables).

---

## 1. Companies, users, roles

- **Multi-company in one install.** Every row carries `company_id`, enforced by a global scope rather than by hand as in riyo. A user can belong to several companies and switches between them in the header. The owner role also has an **All companies** view, but only for dashboards and reports.
- **Intercompany:**
  - A workshop job on a hauling truck creates both sides at once: the workshop's sales invoice and the hauling company's bill, tagged to that truck.
  - The same applies to fuel the workshop sells to hauling trucks (WSTA is a fuel source in the sheets).
  - Both sides always agree. The truck's P&L picks the cost up automatically.
- **Roles (drivers and mechanics never log in):**

| Role | Sees |
|---|---|
| Owner | Everything, plus the all-companies dashboards |
| Hauling admin | Surat tugas, trips, weights, fuel claims, driver pay, partner settlements, hauling invoices and AR |
| Workshop admin | Work orders, parts stock and purchases, mechanic board and commission, workshop invoices and AR |
| Kantin admin | Sales, purchases, stock, who owes what |
| Accountant (later) | GL, Mekari reports, period lock |

Permissions use route names checked against Spatie, like riyo's `AuthorizeRoute`. They are enforced from day one, with no shadow mode.

## 2. Shared building blocks

- **Contacts:** one master. A contact can be any mix of customer, supplier, employee, driver, mechanic and truck partner (riyo already has `is_customer`/`is_supplier`/`is_employee`). That is how a customer who also supplies spare parts pays with their own receivable.
- **Periods:** one setting per company, default **1–15 / 16–end of month**. Other options are weekly, every 2 weeks and monthly. Periods are gapless; today's sheets overlap on the 15th. Pay slips, partner settlements and the period dashboards all follow it.
- **Deduction ledger ("Potongan"):** any sales invoice can be paid by **potong** instead of cash or credit. That makes it a receivable on a person or partner (driver, mechanic, staff member, truck partner, supplier-customer). The receivable is netted automatically on that person's next pay slip or settlement, across companies.
  - One mechanism covers three cases: the canteen selling to staff, the workshop billing a partner truck, and a customer paying a hauling invoice with spare parts they supplied (an AR–AP offset).
- **AR/AP:** invoices, partial payments (instalments ke-1…ke-n), due dates, aged receivables and payables (Mekari layout), and a statement per contact.
- **Inventory** (workshop and kantin): purchases in, sales out, adjustments and stock opname.
  - Costing is **moving average HPP** (riyo's `InventoryCostService`).
  - A stock card per item shows each movement with the running quantity, average cost and value.
  - Minimum stock and low-stock flags (already in the workshop sheet).
- **GL:** each document posts its journal automatically (riyo's `AccountingJournalService` rules: balanced per call, leaf accounts only, period lock, inactivate-and-repost to edit). System accounts come from a per-company mapping, never from hard-coded COA codes. Reports read only the GL or the documents, never a stored balance.
- **Numbering:** `<PREFIX>-{YY}{MM}-{NNNN}` per company, drawn inside the save transaction.
- **UI:** **Inertia + React + shadcn/ui** (user, 2026-10-30, chose design B in a side-by-side comparison with a restyled Filament and Tabler; see `design/` on branch `proto/compare`). Bahasa Indonesia. Pickers read `[CODE] Name` and are searchable. Top navigation, dense tables with search and filters.
  - Pages live under `/{HL|WS|KT}/...`, one company at a time; the owner switches company from the top bar.
  - Roles are fixed (user, 2026-10-30): Pemilik and Akuntan for the group; Kepala, Admin and Kasir per company. The owner manages users at `/pengguna`.
  - Filament, which built the first prototype, was removed once every page had moved.
- **Truck:**
  - Code (e.g. AL 08), plate, type, ownership **Own / Partner** (+ partner contact), purchase or lease start.
  - Leasing (monthly instalment, tenor, remaining), DP owed, other loans.
  - Status Active / Sold / Off.
  - The **lifetime** view of a truck is everything ever posted to it.
- **Driver:** code, name, phone, active. Base wage per trip comes from the wage table below.
- **Pit (Tambang)**, **Port (Pelabuhan)**.
- **Route (Ritase):** code `RTS-<pit>-<port>`, pit, port, **distance (km)**, **standard liters** (optionally per truck type).
- **Wage table:** route × truck (or truck type) → driver wage per trip. Today that is 75 rows, e.g. Rp 138,000.
- **Customer rate card:**
  - customer × route → **rate in Rp per ton-km**;
  - **billing weight basis**: pit / destination / lower of the two, default destination;
  - **shrinkage tolerance %** (default 0.5%).
- **Fuel source:** Port / WSTA, with a price per liter and its effective date.
- **Advance %:** the share of the trip wage paid to the driver at departure, configurable per company. Default 20%.

### Daily flow
1. **Surat Tugas** (admin):
   - Picks truck, driver, route, customer, DO no, SKB no and date.
   - Prints one A4/half-page letter.
   - Records the driver's **advance** (advance % × trip wage).
2. **Trip result:**
   - **Pit weight** (gross − truck tare = net) and **destination weight** (gross − tare = net).
   - **Shrinkage (susut)** in kg and %. A trip over tolerance is **flagged** in v1, with no pay deduction.
3. **Income** = distance × rate (Rp/ton-km) × billed tonnes, using the weight basis from the customer's contract.
   - Example from Sept: 42 km × 1,820 × 29.38 t = Rp 2,245,795.
4. **Fuel claim** (admin enters it for the driver):
   - Covers one trip or several. Gives liters and Rp per fill, fill place (port or WSTA) and receipt photo.
   - Expected liters = the sum of the routes' standard liters.
   - A claim over the **tolerance (default 10%, configurable)** is flagged. The admin approves it, cuts it or rejects it.
   - The difference is logged per driver and per truck. This is the honesty record.
   - A WSTA fill is an intercompany fuel sale (§1).
5. **Unexpected expenses** on a trip or a truck (tolls, fines, a tyre on the road): an expense line tagged to the truck and, optionally, the trip.
6. **Customer invoice:** groups the period's trips per customer. AR, partial payments, offset through the deduction ledger.

### Period close
- **Driver pay slip:** trip wages − advances already paid − deductions (canteen, workshop potong, other) = net payable. Posted as wage expense, tagged to each trip's truck.
- **Partner settlement (partner trucks only):**
  - The period's truck income − driver wages − fuel − workshop (parts and service) − leasing and DP instalments − other expenses − **the previous period's carried loss**.
  - A positive result is payable to the partner. A negative result **carries forward** to the next period.
- **Truck P&L** (own and partner trucks): the same formula. It is the main report.

### Reports and dashboards
- **Per truck:**
  - Income, each cost line, profit, and the cumulative lifetime figure.
  - Trips and tonnes.
  - **Occupancy** = days with a trip ÷ days in the period (workshop days shown separately).
  - Fuel variance, shrinkage, and a **keep or sell** signal from lifetime profit and the last 3 periods' trend.
- **Per driver:** trips, tonnes, income generated, pay, fuel variance, shrinkage flags.
- **Per route:** trips, tonnes, income per trip, fuel per trip, profit per trip.
- **Company:** monthly P&L (Mekari layout), AR aging per customer.

## 4. Workshop (WSTA)

- **Masters:**
  - Spare parts: about 945, with code, name, unit, sell price, min stock.
  - Services: about 300, with code, name, default service fee.
  - Vehicles (about 94; Internal / External / Franchise, + owner contact).
  - Mechanics.
  - **Service-fee split** per company (today: Mekanik 60% / WSTA 40%).
- **Work order:**
  - Vehicle, driver, **in date/time and out date/time**, complaint, assigned mechanic(s).
  - Lines: parts (qty × sell price) and services (fee).
  - Each part line can carry its own service fee, as the sheet does today.
  - Payment cash / credit / **potong**.
  - Finishing it posts the sales invoice, takes the stock out at average HPP and logs the mechanics' work.
  - A job on a hauling truck auto-bills the hauling company (§1).
- **Mechanic board:**
  - Who is on which vehicle now, idle mechanics, vehicles waiting.
  - **Occupancy %** per mechanic per period.
  - Work log per mechanic (jobs, hours, fees).
- **Mechanic commission per period:** base pay + mechanic share × the service fees of the jobs they did.
  - With several mechanics on one job, the share is split evenly by default and can be edited per job.
  - Same pay-slip mechanics as drivers, including deductions.
- **Purchases:** from external suppliers or WSB (to confirm what WSB is). Cash, credit with instalments, or potong.
- **Fuel:** a stock item sold to hauling trucks (intercompany) and to outside vehicles.
- **Staff payroll (simple):** base + overtime + bonus − deductions per period, as in the sheet. No PPh21/BPJS.

## 5. Food store (Kantin)

- Items (about 54), purchases, sales (about 400–800 lines per half month, so the sales screen must be a **fast cashier-style entry**: scan or type a code, enter qty, done).
- Customers are mostly staff and drivers. Payment **cash or credit** only (user, 2026-10-30: the kantin never decides potong gaji).
  - Whoever makes a pay run (driver slip, partner settlement, mechanic commission) ticks, per person, whether that person's open kantin credit up to the period's end is deducted there. Unticked credit stays open, to be paid in cash or deducted by a later run.
- Stock card and average HPP. A **who owes what** list. Simple P&L (sales − HPP − staff pay).

## 6. What carries over from riyo

| riyo module | armada |
|---|---|
| Sales (order → delivery → invoice) | **Simplified:** direct invoice (workshop work order, kantin sale, hauling invoice). No SO/SD chain. |
| Purchases (PO → receipt → invoice) | **Simplified:** direct purchase invoice that receives the stock. PO is optional, later. |
| Expenses | **Kept,** with a truck/trip tag. |
| Inventory, moving-average HPP, stock card, opname, adjustments | **Kept** (logic copied). |
| Production, packing, overhead absorption | **Dropped.** |
| Fixed assets / depreciation | **Dropped in v1.** Trucks are their own master. Depreciation is a later option. |
| GL, manual journal, period lock, COA mapping | **Kept** (logic copied). |
| Bank reconciliation | **Dropped in v1.** |
| Mekari reports | **Kept, in part:** P&L, balance sheet, GL, AR/AP aging, stock and HPP. The rest come later. |
| Roles/permissions, audit logs, document numbering, one-shot save token | **Kept** (pattern copied). |
| **New** | Trucks, drivers, routes, rate cards, surat tugas, trips with weights, fuel claims, pay slips, partner settlements, deduction ledger, work orders, mechanic board, intercompany auto-billing, owner dashboards. |

## 7. Data migration (go-live)

- **Masters,** imported once from the latest Lark period: trucks, drivers, routes, pits, port, wage table, rate cards, customers, suppliers, parts, services, prices, kantin items, staff.
- **Opening balances** on the go-live date:
  - stock quantity and average cost per part and item (one stock count; the import replaces the per-period re-keying);
  - open AR and AP invoices with their remaining amounts;
  - each partner truck's remaining leasing, DP, spare-part and loan balances and carried loss;
  - driver and staff deductions outstanding.
- **Import format:** an Excel template per master and balance, validated row by row with an error list before anything is written. The Lark tables can be exported to Excel as the source.
- **History:** Sept–Oct trips are optional, imported only if the owner wants truck and driver P&L to start with history. The cost is one importer for trips and fuel.

## 8. Hosting

- **Mocks:** static files on the staging server (178.128.93.203), new port **:8083**, beside the riyo preview.
- **App:** its own small VPS, with its own MySQL 8, daily DB backup and Discord error alerts. It never shares a box or a database with riyo or ucp.

## 9. Codebase

**A new git repo with a fresh Laravel app and Filament** (Livewire and Tailwind, Spatie permissions, MySQL 8 in production). It copies riyo's *logic*, not its tables, migrations or Blade/jQuery pages.
- Before 2026-10-30 the plan was Blade + Bootstrap like riyo. The user switched to Filament for a better UI and faster CRUD.

| Option | Cost / risk |
|---|---|
| **Fresh repo, copy logic (chosen)** | Clean schema built for trucks, work orders and the deduction ledger. Migrations run on a fresh database. Company scoping is global. About 4–6 weeks to the first working module, and most of that overlaps the mock phase. Copied services (journal posting, average costing, aging, permissions) keep riyo's tested rules. |
| Fork riyo's code | Fastest first screen, but about 30 unused domains and 300 migrations that don't run fresh, plus manual company scoping. You'd pay for that clutter on every change. |
| Fresh, different stack | Fastest CRUD, but every accounting rule riyo already solved gets rebuilt. |

**Improvements over riyo:**
- Eloquent models with a company global scope.
- One squashed schema.
- Feature tests on **MySQL** (riyo's sqlite tests can't cover MySQL-only SQL).
- A seeder that produces a working login.

## 10. Plan

| Phase | Output | Length |
|---|---|---|
| 0. Prototype | A clickable **Filament** prototype on the anonymized Sept/Oct sample data, with 4 perspectives: **Owner**, **Hauling admin**, **Workshop admin**, **Kantin admin**. Its masters and screens grow into the real app. The static `mock/` (2026-10-29) stays as the reference for screens and numbers. | 1–2 weeks |
| 1. Foundation + Workshop | Repo, auth and roles, companies, contacts, periods, inventory and average HPP, GL, the workshop end to end, the parts import. **Workshop first because the stock re-keying is the most urgent pain.** | 3–4 weeks |
| 2. Hauling | Masters, surat tugas, trips and weights, fuel claims, driver pay, partner settlement, truck/driver/route reports, intercompany billing | 3–4 weeks |
| 3. Kantin + owner dashboards | Cashier entry, potong on pay slips, all-companies dashboards | 1–2 weeks |
| 4. Go-live | Import, parallel run for one period against Lark, cutover | 1 period |

### Mock UI worktrees
1. `mock/base`: the shell (sidebar, company switcher, role switcher), design tokens copied from riyo's redesign, and the shared fake-data JSON. **It has to land first;** the other four build on it.
2. Then, in parallel, one worktree each:
   - `mock/owner`
   - `mock/hauling`
   - `mock/workshop`
   - `mock/kantin`

## 11. Open questions (to settle during the mocks)

1. What is **WSB** (supplier type, and "Rekap Pembelian WSB")? A 4th company, a sister workshop, or a supplier group?
2. The legal names of the three companies, and whether each keeps its own chart of accounts (default: one shared Mekari-style template, copied per company).
3. Does the hauling customer pay on the **destination weight** for every current customer, so the rate card defaults are right?
4. The fuel price per liter in Master Harga Liter is Rp 25,525. Is that a per-liter price, or does it include something else?
5. Should a truck's **lifetime** start at purchase (needing a purchase price and history) or at go-live?
6. ~~**Fuel is about 27% above the route standard liters** across all trucks in Sept–Oct.~~ **Decided 2026-10-30: recalibrate.** The standards were stale (the overrun was nearly uniform across trucks and drivers). Each route's standard is reset to its actual average per trip (the "Kalibrasi standar solar" button on Rute & Upah, `FuelStandards::calibrate`). The 10% tolerance then flags real outliers. Trips already issued keep their old standard.
   - After recalibrating, some trucks still run about 40% over on the same routes (AL 03, AL 81). Open: is that the truck (model, age), which would call for a standard per truck model, or the driver?

## 12. Data issues found in the Lark sheets (the importer must catch them)

- Periods overrun: "Oktober periode 1" holds trips to 27 Oct, and "Periode 2" starts 13 Sep.
- The same truck is typed two ways (`HRN12` / `HRN 12`). Codes need a trimmed, case-insensitive unique check.
- A September sale is dated 2026-10-30. Dates outside the import period get refused, row by row.
- Kantin items with buy price > sell price: buy per pack, sell per piece. Items need a **unit conversion** (pack → piece).
- Most workshop parts have **no buy price**. Average HPP starts only from the opening stock count with a cost, and from purchases after that.
- The workshop's "Harga Service" column holds the line price for parts too. Mechanics are attached only to service (`SV-`) lines.
