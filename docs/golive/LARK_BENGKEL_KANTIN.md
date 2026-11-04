# Lark Bengkel & Kantin → armada (go-live stock)

User decision, 2026-11-04: opening stock is Lark's own roll-forward. Every item whose Lark figure can't be trusted is marked, to be counted on go-live day. Lark gets re-reviewed once armada's functions have passed.

## Runbook

1. Extract the newest base and the one before it. Paste [`lark_base_extract.js`](lark_base_extract.js) into the Lark console of each base; it takes every table, with its record ids.
2. Make the count sheet (CSV, `;`, opens in Excel):
   ```bash
   php artisan golive:lark-stock-sheet lark-Workshop-<newest>.json lark-Workshop-<previous>.json --out=bengkel-hitung-stok.csv
   ```
   Marked items come first. Each has **Perlu dihitung = Ya**, a reason, and **Stok fisik** left blank.
3. Count the marked items, write each count into **Stok fisik**, and give a name or real code to every row marked "kode tak ada di Master Barang".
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
