# Lark Bengkel & Kantin → armada (go-live stock and open balances)

User decision, 2026-11-04: opening stock is Lark's own roll-forward. Every item whose Lark figure can't be trusted is marked, to be counted on go-live day. Lark gets re-reviewed once armada's functions have passed.

## Go-live order

Rehearsed start to finish on an empty MySQL database, 2026-11-04. Run in this order; every step but the first is a dry run until `--apply`, and re-running adds nothing.

1. `php artisan migrate --force`, then `golive:start`. It makes the three companies, the owner's login (it asks for the password) and the periods. Never run `db:seed` on this database: that brings sample data and logins whose password is "password".
   ```bash
   php artisan golive:start --owner=<email> --period="2026-09-P2|Sep periode 2|2026-09-13|2026-09-30" --period="2026-10-P1|Okt periode 1|2026-10-01|2026-10-31" --period="2026-11-P1|Nov periode 1|2026-11-01|2026-11-15" --period="2026-11-P2|Nov periode 2|2026-11-16|2026-11-30"
   ```
2. Add the billed customer on the Kontak page: `--customer` needs one, and Lark has none. Until it is known: "Pelanggan Hauling", code `CS-HL`.
3. `golive:import-lark-hauling` ([LARK_HAULING.md](LARK_HAULING.md)). It also writes Lark's Upah Angkut as that customer's Tarif, from the day each rate started. Every truck it makes is also a Bengkel vehicle (internal, owner = the truck's partner), as is any truck added later; a plate Bengkel already has as an outside vehicle is left alone.
4. `golive:import-items`, once for Bengkel and once for Kantin (Runbook below).
5. `golive:import-lark-opening` (Open balances below). It needs the fleet from step 3. It also loads every row of Master Supplier, Master Costumer, Master Mobil and Master Karyawan, open balance or not.
6. Give armada a hostname of its own (its own domain or subdomain, not just a port on a host another Laravel app uses). Every Laravel app writes a cookie named `XSRF-TOKEN`, browsers share cookies across ports, so with riyo open on the same host most saves fail with "Sesi Anda sudah diperbarui…". On staging, use http://armada.178.128.93.203.sslip.io:8083 for the same reason.
7. Add the other logins at `/pengguna` from `storage/app/golive/akun-production.csv` (one row per person: name, email, and a group role or a role per company), and turn `DEV_LOGIN` off first if this is a shared server. Set `SESSION_LIFETIME=720` in the server's `.env`, so a Kasir page open through a shift doesn't sign out.
   - Passwords never go in the sheet. The owner types a temporary one per person and tells them in person; each changes it at the account menu → **Ganti kata sandi** on first sign-in.
   - Forgotten password: there is no email reset. The owner sets a new one at `/pengguna`.
   - Someone leaves: the owner opens them at `/pengguna` and unticks **Aktif**. They're signed out on every device at once ("remember me" included), can't sign in again, and what they did stays in Riwayat Perubahan. A new password does the same sign-out without blocking the account.
   - Five wrong passwords for one email from one address lock that sign-in for a minute.
8. Set up backups ([BACKUP.md](../BACKUP.md)) before the first real entry.
9. Once every import is in and checked, set **Tanggal penguncian** to 31 Okt 2026 (the last Lark day) on the Periode page of Hauling, Bengkel and Kantin, as Akuntan or Pemilik. Lark's history then can't be edited by accident; an Akuntan moves the date back to correct it.

## Runbook

1. Extract the newest base and the one before it. Paste [`lark_base_extract.js`](lark_base_extract.js) into the Lark console of each base; it takes every table, with its record ids.
2. Make the count sheet (CSV, `;`, opens in Excel):
   ```bash
   php artisan golive:lark-stock-sheet lark-Workshop-<newest>.json lark-Workshop-<previous>.json --out=bengkel-hitung-stok.csv
   ```
   Marked items come first. Each has **Perlu dihitung = Ya**, a reason, and **Stok fisik** left blank.
3. Count the marked items, write each count into **Stok fisik**, and give a name or real code to every row marked "kode tak ada di Master Barang". Hand the counting staff [PETUNJUK_HITUNG_STOK.md](PETUNJUK_HITUNG_STOK.md) (Bahasa) with the sheets. A row marked to count with a blank Stok fisik is refused by the import (since 2026-11-09), so a missed count can't load as 0.
   On 2026-11-08 the Okt periode 1 sheets in `storage/app/golive/` got these names prefilled from the code Lark used (28 rows, marked "Nama diisi dari kode Lark"; change any that are wrong). Four rows that were an existing item typed by name were folded into that item and dropped (the item's Alasan says so); KAWAT LAS LB52U 2,6MM's Stok fisik became 59. Both sheets dry-run with 0 errors; the originals are `*.sebelum-nama.csv`.
   **Harga beli, before the real load (user, 2026-11-08).** 480 Bengkel items hold stock but have no Harga beli in Lark (Rp 772 M at selling price). Loaded as they are, they enter at HPP Rp 0, so every sale of them shows its whole price as profit, and moving average keeps part of that 0 even after the next purchase. For go-live:
   - On count day the admin writes the real Harga beli, from supplier receipts, for the 131 items in `bengkel-harga-beli-prioritas.csv` (80% of that value, highest first), then copies them into the count sheet.
   - The rest get 58% of their Harga jual: the median cost-to-price ratio of the 81 items that have both prices (the middle half runs from 36% to 67%, so one item's estimate can be far off). Mark them "perkiraan" in Alasan.
   - 73 items have no Harga jual either, mostly used or broken parts (BEKAS, RUSAK). They stay at 0.
   - `bengkel-hitung-stok.uji-perkiraan.csv` puts the 58% on every item, for testing the flow only, never for the real load. Its Alasan rows start "UJI:". It dry-runs with 0 errors.
   **Kantin Harga beli is per piece.** The import values opening stock at Harga beli for each piece, but five Kantin items carry a pack price above their selling price. COCA COLA, FANTA MERAH and SPRITE: Rp 8.000 against Rp 4.300. 76 APEL: Rp 18.000 against Rp 14.000. PINBOLT: Rp 29.000 against Rp 26.500. On count day the Kantin admin writes the real price per piece into the sheet (it is not guessed). A pack bought later is entered on the purchase line with its own "isi", so only the opening needs this. In the flow test (2026-11-08) the till warned "harga beli Rp 8.000 > jual" on every Coca Cola sale.
4. Load the sheet:
   ```bash
   php artisan golive:import-items bengkel-hitung-stok.csv --company=WS --date=<count date>
   ```
   Do a dry run first, then add `--apply`. The import reads only its own columns; Lark's figures in the other columns are for the people counting.

## Lark's formula and the marks

- **Stock Akhir** = Stock Barang Awal + all Purchase QTY − all Sales QTY of the item code. This is the formula in Lark's Stock table; codes are compared ignoring spaces and case.
- **Services** (`SV-`) have no stock and are never marked for it.

An item is marked when:
- **stok Lark minus**: more was sold than Lark ever had.
- **terjual/dibeli tapi tak ada di tabel Stock**: it moved, but the period was never given its opening stock.
- **awal periode ≠ akhir periode lalu**: the opening was re-keyed differently from the last close. In Kantin many of these are exactly ×2 or ÷2 (pack vs piece).
- **kode tak ada di Master Barang**: a name was typed as the code. "namanya sama dengan …" names the item it most likely is.
- **kode dua kali di Master Barang**: one code, two items.

## Open balances

User decisions, 2026-11-04: load what Lark says is still open; work on the Hauling fleet is owed by Armada Hauling but adds no truck expense, so Hauling keeps matching Report Houling; each person's pay sits in one company.

1. Extract the newest Workshop and Kantin bases and the ones before them.
2. Fill **Perusahaan** (HL, WS or KT) in the staff sheet: columns Kode; Nama; Gaji pokok; Perusahaan. A blank stops the load. The seven people are in both Lark bases, so Lark takes their pay off both profit figures.
3. Dry run, after the Hauling import (the fleet's codes come from it):
   ```bash
   php artisan golive:import-lark-opening <workshop-newest>.json <workshop-before>.json <kantin-newest>.json <kantin-before>.json --staff=gaji-karyawan.csv
   ```
4. Set each base's **Total Penjualan** and **Total Pembelian** beside Lark's Total Perhitungan, read the customers and suppliers, fix every error in Lark, extract again, then add `--apply`. A second run skips what is loaded, because its payments are armada's from then on.

How it reads Lark:
- **People** come from Master Karyawan. Code prefix `D` is a driver and anyone else is staff. Whoever a job names in Kode Mekanik, and codes starting `MK`, `KM`, `HM` or `EL`, can be picked as mechanics. Fix a wrong one on the contact page.
- **Open** means listed in the newest base's Piutang costumer or Hutang Supplier, minus the payment tables. Lark carries unpaid invoices forward without their lines, so those come from the base before.
- **Billed** is the price typed on the line, else Master Harga Barang. Lark's Total Penjualan uses only the master, so it leaves out typed service prices (Okt: Rp 359.915.000 against Rp 374.003.000 billed). The Total Tagihan stored on Piutang costumer agrees with the typed price.
- **Who owes** comes from Master Mobil: owner WSTA, or a Hauling truck not listed there, owes as Armada Hauling; anyone else owes under their Master Costumer code.
- **Each document** has source `lark`, no lines and a total of what is left. It moves no stock, can't be edited, and stays out of sales, profit and commission figures.

Results on the Okt P1 bases (2026-11-04):

| | Documents | Open |
|---|---|---|
| Piutang Bengkel | 172 from 178 Lark rows (7 invoices split over two vehicles; 13 rows hold no value) | Rp 540.173.000, of which Armada Hauling at least Rp 448.143.000 |
| Hutang Bengkel | 39 | Rp 324.693.918 |
| Piutang Kantin | 7 | Rp 85.000 |
| Gaji pokok | 7 people | Rp 13.050.000 per period |

Decided (user, 2026-11-08):
- **No vehicle** on TA-26176, TA-26177, TA-26197, TA-26256 (Rp 41.730.000), and RHM 09 on TA-26255 (Rp 5.400.000), in neither Master Mobil nor Hauling: billed to Armada Hauling on the placeholder vehicle `TANPA PLAT`. Any invoice whose plate Lark doesn't know loads the same way and is listed as "cek".
- **Staff:** all seven people's pay sits in Bengkel (WS).
- **Billed customer:** a placeholder, "Pelanggan Hauling" (code `CS-HL`), renamed on the Kontak page once known.
- **Lark ends at Okt periode 1** (no November base). Data covers 13 Sep to 31 Oct; Sept periode 1 (1–12 Sep) is not loaded. On 8 Nov every Workshop, Kantin and Hauling base matched the extracts value for value.

To check:
- **AL 02, AL 04, AL 05:** Master Mobil lists them under WSTA, but Hauling has no such truck, so a new work order for them is refused until the truck exists.
- **Invoices worth Rp 0:** 10 rows have services or parts but no price, and TA-26285 has a price but no qty, so nothing loads for them. If they were really billed, enter the price in Lark and extract again.
- **Credit purchases missing from Hutang Supplier:** 7 October invoices, Rp 20.842.038. They are not loaded; Lark also drops paid invoices from that table, so find out whether they were paid.
- **Six Hutang invoices have no Tanggal Pembelian** (Rp 14.515.456): they load dated on the last purchase day, so only their age is approximate.
- **HRN 12:** Hauling has it as an own truck, while Master Mobil bills UTUT (Rp 34.490.000 open in UTUT's name).
- **No customer payment** is recorded in Lark for Sep or Oct. Confirm with the accountant before go-live.

## October replay (2026-11-04)

Lark's raw October lines went through armada's real saves in date order on a scratch MySQL: 44 Bengkel and 11 Kantin purchases, 123 work orders, 860 Kantin sales, 311 trips, 208 fuel claims, then slips, invoices, commission and the pay run. No save failed. Lark's figures are its own Total Perhitungan and Report Houling.

| | Lark | armada | Difference |
|---|---|---|---|
| Bengkel sales | Rp 359.915.000 | Rp 374.003.000 | Rp 14.088.000: Lark's total leaves out typed service prices |
| Bengkel purchases | Rp 320.646.374 | same | 0 |
| Bengkel HPP | Rp 129.083.730 | Rp 150.754.183 | Rp 21.670.453, below |
| Jasa and commission 60% | Rp 20.890.000, Rp 12.534.000 | same | 0 (Lark's side is worked out from its lines) |
| Kantin sales, purchases | Rp 8.358.100, Rp 3.296.216 | same | 0 |
| Kantin HPP | Rp 6.131.436 | Rp 6.147.436 | Rp 16.000: moving average |
| Hauling income, wages, litres, solar | Rp 890.555.405, Rp 57.146.000, 16.585 L, Rp 427.457.725 | same | 0 |
| Closing stock per item | Stock Barang Awal + in − out | same on all 711 items | 0 |

- **Bengkel HPP:** Rp 18.186.705 is 12 items with no Harga Beli in Master Harga Barang, which Lark costs at 0 and armada at what was paid. Rp 3.483.749 is moving average against the master price.
- **Not tied:** truck profit. Lark's October Potongan Houling and Perhitungan Biaya Spare Part are still empty, so it has no figure to compare. Armada shows Rp 42.358.680, with Bengkel at selling price.
- **Zero cost:** about Rp 146 M of October parts sold at HPP 0, because the items have no purchase price in either system. Both margins are overstated by the cost of those parts. `bengkel-tanpa-harga-beli.csv` lists the 121 items by sales.
- **Mechanics** are taken from the people Lark's jobs name, plus code prefixes MK, KM, HM and EL.

## MySQL 8.0 and parallel saves (2026-11-05)

Staging runs MySQL 8.0.46, and the rehearsal and replay above ran on 9.7, so everything was repeated on a scratch 8.0.46.

- **Load:** every step of Go-live order, from empty, gave the same figures; a second run added nothing.
- **October replay:** every figure in the table above came out the same, and no save failed.
- **Pages:** 58 of 58 with the Lark data loaded.
- **Parallel saves:** 8 sessions fired kantin sales, purchases, work orders (fleet and outside), trips, expenses and fuel claims at the same moment, through the real routes on 8 PHP workers.

| | Saves | Failed |
|---|---|---|
| Before the lock, one type at a time | 144 | 111 (duplicate number, HTTP 500) |
| After, one type at a time | 144 | 0 |
| After, all types mixed, plus fuel claims | 224 | 0 |

After the runs every number series had no gap and no repeat, InnoDB logged no deadlock, the longest row-lock wait was 127 ms, and each stock-out on the two items under test matched a serial recalculation of the average cost.

`Numbers::next` must run inside the transaction that saves the document: it holds `number_lock` until commit, so new documents queue across all companies. sqlite ignores locks, so the test suite can't show this; repeat the burst on MySQL after changing a save that draws a number. Not burst-tested: slips, invoices, settlements and pay runs, which draw inside their own transaction and are run by one person per period.

## What the Okt P1 bases gave (2026-11-04)

| | Items | To count | Minus | No Stock row | Opening ≠ close | Not in Master Barang | Code twice |
|---|---|---|---|---|---|---|---|
| Bengkel | 951 | 101 | 43 | 54 | 48 | 31 | 3 |
| Kantin | 55 | 22 | 12 | 9 | 16 | 1 | – |

An item can have more than one reason.

Also from that run:
- 440 Bengkel items have no Harga Beli in Lark, so their stock enters armada with HPP Rp 0 until their first purchase.
- Both "Oktober Periode 1" bases cover all of October.
- Kantin Sept P2 holds four hidden copies of its sales table, which are ignored.
