# armada mock UI

A static, clickable mock: plain HTML, CSS and JS with no build step and nothing saved. It is for the owner and the admins to click through before the real app is built (spec: `../docs/SPEC.md`).

## Run it
```bash
cd mock && python3 -m http.server 8090
```
Open http://127.0.0.1:8090/. Opening the files directly (file://) also works in most browsers.

## Layout
| Path | What | Who edits |
|---|---|---|
| `assets/tokens.css` | Colours, spacing, type, copied from riyo's redesign (`--ar-*`). | mock/base only |
| `assets/app.css` | Shell and components: `.card`, `.grid`, `.kpi`, tables, `.chip.ok/warn/bad/info`, `.bar`, `.form`/`.field`, `.btn`, `.notice`. | mock/base only |
| `assets/app.js` | Shell plus helpers (`Mock.*`, below) and shared business numbers (`Mock.calc`). | mock/base only |
| `assets/data.js` | `window.DATA`: sample data from the Lark sheets, anonymized. | mock/base only |
| `<perspective>/nav.js` | That perspective's sidebar. | its worktree |
| `<perspective>/*.html` | That perspective's pages. | its worktree |

Each perspective worktree (`mock/owner`, `mock/hauling`, `mock/workshop`, `mock/kantin`) touches **only its own folder**. That way the four branches merge without conflicts.
- Need a new shared component, helper or data field? Add it locally in your folder first (a `<style>` in the page, or a `local.js`) and list it in your hand-over note.
- mock/base lifts anything that two perspectives need.

## A page
```html
<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>armada mock</title>
<link rel="stylesheet" href="../assets/tokens.css"><link rel="stylesheet" href="../assets/app.css">
<script src="../assets/data.js"></script><script src="../assets/app.js"></script><script src="nav.js"></script>
</head>
<body data-page="perjalanan.html" data-title="Perjalanan & Timbangan">
<main> ... </main>
<script>Mock.ready(() => { /* build the page */ });</script>
</body>
</html>
```
- When you build a page, remove `'todo'` from its line in `nav.js`. A `todo` link shows greyed out and toasts "belum dibuat".
- The shell supplies the sidebar, the company picker, the period picker (`Mock.period()`), the perspective switcher and the theme toggle.

## Helpers
- `Mock.rows(DATA.x.<name>Cols, DATA.x.<rows>)` turns the array rows into objects.
- `Mock.rp(n)` gives Rp 1.234.567.
- Other formatters: `Mock.n(n, d)`, `Mock.pct(r, d)`, `Mock.date(iso)` (24 Sep 2026).
- `Mock.label(code, name?)` gives `[D-04] Dedi Santoso`. Every picker and list shows people and records this way.
- Markup helpers: `Mock.chip(text, 'ok'|'warn'|'bad'|'info')`, `Mock.bar(share)`.
- `Mock.kpis(el, [[label, valueHtml, noteHtml]])`.
- `Mock.table(el, {cols:[{key,label,num,fmt,total}], rows, sort, desc, search, tools})` gives a searchable, sortable table with a total row.
- `Mock.toast(msg)` stands in for every save: "Tersimpan (mock)".
- `Mock.calc.truckPL(periodId)` returns per-truck income, driver wage, fuel, workshop, leasing and profit, plus occupancy, fuel variance and a partner truck's carried loss. Owner and hauling **must** use it, so both show the same numbers.

## Rules (from the spec and riyo's UI standard)
- UI text in Bahasa Indonesia. Numbers in id-ID format.
- Pickers read `[CODE] Name`, never `CODE - Name`.
- Forms are dense: 4 fields a row, totals under the lines, a sticky summary where the form is long. Entry never navigates away mid-form: a quick-add opens an in-page modal.
- Every list has search. Every report has groups with totals and Excel/PDF export buttons (they can just toast in the mock).
- Show a difference as a visible notice, never hide it. Examples: fuel over tolerance, shrinkage, buy price missing.
- Easy beats complete. One clear primary action per screen.
- Drivers and mechanics never log in. Admins enter everything for them.

## About the data (`assets/data.js`)
- **Source:** the owner's Lark Base sheets, Hauling/Workshop/Kantin, Sep periode 2 and Okt periode 1.
- **Anonymized:** names of people, customers, suppliers, partners and pits. **Kept as is:** truck codes, item names, prices, weights, liters.
- **Pre-computed:** hauling totals per truck, driver and route come from all 432 trips. Only the last 70 trips are kept as rows.
- **Mock-only additions:**
  - 4 partner trucks with leasing and DP balances;
  - 2 external workshop vehicles;
  - potong as the payment on partner-truck workshop jobs and on every third kantin sale;
  - line prices where the sheet left 0.
- **Real issues found in the sheets.** The import has to catch these, and the mock should show them:
  - The "Oktober periode 1" sheet runs to 27 Oct, and "Periode 2" starts 13 Sep.
  - A truck code appears as both `HRN12` and `HRN 12`.
  - A September sale is dated 2026-10-30.
  - Kantin items with buy > sell (pack price vs unit price). Units need a conversion.
  - Most workshop parts have no buy price, so HPP can't be computed until purchases come in.
  - **Fuel actually used is about 27% above the route standards** across all trucks.
