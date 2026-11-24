# Lark Hauling → armada (go-live import)

Decided with the user on 2026-11-03: the trip and fuel history comes over, and every truck's fuel estimate starts from 0 L on go-live day.
The import is a one-time go-live load. armada has no page for it.

## Runbook

1. Open each Hauling base in the browser, one per half-month (e.g. "Houling September Periode 2").
2. Paste [`lark_hauling_extract.js`](lark_hauling_extract.js) into the developer console. It downloads `lark-<base>.json`.
3. Do a dry run on all files at once, on a copy of the database:
   ```bash
   php artisan golive:import-lark-hauling lark-*.json --customer=<code> --user=<id> --start=<go-live date> --detail
   ```
4. Compare the dry run with Lark:
   - **Pendapatan** of each base must equal that base's **Report Houling** total in Lark. Sept P2 is Rp 545.339.143,44.
   - `--detail` lists Pendapatan per truck × route, the same cells as Report Houling.
5. Fix every `error` row in Lark, export again, and run again. `cek` rows are listed but don't block the import.
6. Add `--apply` to write. It is one transaction. Afterwards the command re-reads what it wrote and fails if any truck × route cell differs from Lark.

Re-running is safe. Every Lark row it has written is recorded in `import_refs` (source, base token, table, record id → armada row) and skipped next time. A base that was re-exported with new rows adds only those rows.

## Mapping

The import takes only typed-in values. Lark computes PENDAPATAN, JARAK and Upah Driver in the browser, so the import recomputes them the way Lark does, from the **same base's** masters.

### Masters

| Lark table · field | armada | Rule |
|---|---|---|
| Master Tambang · Kode, Nama | `hauling_places` kind `pit` | Matched by code |
| Master Pelabuhan · Kode, Nama | `hauling_places` kind `port` | Matched by code |
| Master Ritase · Kode Ritase, Kode Tambang, Kode Pelabuhan, Jarak | `hauling_routes` code, origin, destination, `km` | Matched by code. The newest base wins |
| Master Liter · LITER PENGISIAN | `hauling_routes.standard_liters` | Master Ritase's own Liter is empty in Lark |
| Master Upah · Kode Ritase × Kode Mobil · Upah | `hauling_wages` (route × truck). `default_wage` is the route's most common Upah | |
| Master Mobil · Kode Mobil, Nama Costumer | `trucks` code. "TUNAS ABADI" = the group's own truck; any other name must exist as a Mitra truk | Existing trucks are kept as they are |
| Master Driver · Kode, Nama, No HP | `contacts` with `is_driver` | Matched by code. An existing contact keeps its armada name, and a different Lark name is listed as `cek` |
| Perhitungan Houling · Upah Angkut | `hauling_rates` of `--customer`, from the first day of each rate; Tolerance and basis stay at their defaults | A new surat tugas needs a Tarif |
| Master Harga Liter · Pemilik Solar, Harga Jual | The fuel claim's `port_price` / `wsta_price` | Company settings are not changed |

### Trips: Perhitungan Houling (Harian) → `hauling_trips`

| Lark | armada |
|---|---|
| NO DO | `do_number` (NO SKB is not kept) |
| Tanggal Berangkat (midnight in the base's zone) | `date` |
| Kode Mobil / Kode Driver / KODE RITASE | `truck_id` / `driver_id` / `route_id` |
| Tonase (KG) | `pit_kg` = `destination_kg`, because Lark keeps one weight; `weight_basis` = destination |
| Upah Angkut | `rate_ton_km` |
| JARAK (formula) | `km` from the base's Master Ritase |
| PENDAPATAN = JARAK × Upah Angkut × ton (formula) | `income`, worked out by the trip itself the same way |
| Upah Driver (formula) | `wage` from the base's Master Upah |
| (none) | `customer_id` = `--customer`. Lark has no billed customer |
| (none) | `status` done, `source` = `lark`, numbered ST by its date, `created_at` 06:00 WITA that day |

`source = lark` means the trip was paid and settled in Lark. It is never put on a driver slip, a customer invoice or a new fuel claim. It still counts in Laba per Truk, Produktivitas and the truck page.

### Fuel: Solar → `hauling_fuel_claims`

- Each Solar row goes onto the one trip with its NO DO.
- Rows are grouped per truck, driver and day into one **approved** claim, at that base's price, with the note "Impor Lark: <base>".
- PELABUHAN rows become `port_liters`; WSTA rows become `wsta_liters`.

### Go-live

Every active truck gets a Cek tangki of 0 L on `--start`. The running estimate continues from that reading, so the history stays visible but doesn't carry into live data.

## What Lark doesn't have, or gets wrong (dry run of Sept P2)

- **No billed customer, no invoices, no payments.** Opening receivables are a separate decision.
- **One weight per trip**, so the history shows no shrinkage.
- **The fuel litres are the route standard**: 57 / 43 / 45 / 52 L, with no time of day. The history reads as "on standard". Real comparisons start from the go-live Cek tangki.
- **Entry errors**, listed as `cek` rather than guessed:
  - DO 71 and DO 48 are each used by two trips. Their fuel isn't placed.
  - The trips with DO 1921 and DO 1890 weigh 1.921 kg and 1.890 kg, the DO number typed as the tonnage.
  - The trips with DO 575 and DO 2113 have no Solar row.
- **Okt P1 (311 trips, Rp 890.555.405,00, matched to its Report Houling):**
  - The "Oktober Periode 1" base holds the whole of October, 1–31.
  - Its Master Mobil writes "HRN12" while its trips and Master Upah write "HRN 12". Codes are matched without spaces or case and keep armada's or the trips' spelling.
  - Its WSTA fills (67 rows, 3.660 L) come in as WSTA litres.
- **Period edges match (since 2026-11-24).** armada's periods are 1–14 and 15–end, as Lark's "15–31". Trips are placed by their date. Lark's leasing and DP amounts are per half-month (one base per half): Master Truk keeps the monthly figure, double them.
- **Not imported yet:** truck owners' outstanding balances (Sisa Potongan houling: leasing, DP, spare parts, loans) and the driver pay history (Rincian Pendapatan Driver).
