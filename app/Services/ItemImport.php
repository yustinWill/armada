<?php

namespace App\Services;

use App\Models\Company;
use App\Models\Item;
use Illuminate\Support\Facades\DB;

/**
 * Barang & Stok from the Lark export, once at go-live (spec §7; `php artisan golive:import-items`): parts, services and
 * canteen goods with their prices and, optionally, the physical count. check() validates every row against the
 * company's items and writes nothing; apply() writes a file that checked clean. A row matches an item by code, compared trimmed, upper-case and without spaces (`HRN12` = `HRN 12`, spec §12).
 * "Stok fisik" is the count on the import date: the difference from the system posts as an opening movement at the
 * row's buy price, so importing the same count twice changes nothing.
 */
class ItemImport
{
    /** field => column header, as the messages name it. */
    public const COLUMNS = [
        'code' => 'Kode', 'name' => 'Nama', 'kind' => 'Jenis', 'unit' => 'Satuan',
        'buy_price' => 'Harga beli', 'sell_price' => 'Harga jual', 'min_stock' => 'Stok minimum', 'stock' => 'Stok fisik',
        'pack_unit' => 'Satuan beli', 'pack_size' => 'Isi per satuan beli',
    ];

    /** Headers a Lark or hand-made sheet may use instead (lower-case, letters only). */
    private const ALIASES = [
        'kode' => 'code', 'kodebarang' => 'code', 'code' => 'code', 'sku' => 'code',
        'nama' => 'name', 'namabarang' => 'name', 'name' => 'name',
        'jenis' => 'kind', 'kind' => 'kind', 'tipe' => 'kind',
        'satuan' => 'unit', 'unit' => 'unit',
        'hargabeli' => 'buy_price', 'buy' => 'buy_price', 'buyprice' => 'buy_price', 'hargapokok' => 'buy_price', 'modal' => 'buy_price',
        'hargajual' => 'sell_price', 'sell' => 'sell_price', 'sellprice' => 'sell_price', 'harga' => 'sell_price',
        'stokminimum' => 'min_stock', 'minstock' => 'min_stock', 'minimum' => 'min_stock', 'stokmin' => 'min_stock',
        'satuanbeli' => 'pack_unit', 'packunit' => 'pack_unit',
        'isipersatuanbeli' => 'pack_size', 'isi' => 'pack_size', 'isidus' => 'pack_size', 'isipak' => 'pack_size', 'packsize' => 'pack_size',
        'perludihitung' => 'to_count', // golive:lark-stock-sheet's mark: such a row must carry its count
        'stokfisik' => 'stock', 'stok' => 'stock', 'stock' => 'stock', 'openingstock' => 'stock', 'stokawal' => 'stock', 'qty' => 'stock', 'jumlah' => 'stock',
    ];

    private const NUMBERS = ['buy_price', 'sell_price', 'min_stock', 'stock', 'pack_size'];

    public static function key(string $code): string
    {
        return preg_replace('/\s+/', '', mb_strtoupper(trim($code)));
    }

    /**
     * @param  array<int, array<int, mixed>>  $sheet  Spreadsheet::read() rows (keyed by Excel row number)
     * @return array{rows: list<array>, errors: int, warnings: int, missing: list<string>}
     */
    public static function check(Company $company, array $sheet, string $date): array
    {
        $headerAt = array_key_first($sheet);
        $columns = [];
        foreach ($sheet[$headerAt] ?? [] as $i => $header) {
            $field = self::ALIASES[preg_replace('/[^a-z]/', '', mb_strtolower((string) $header))] ?? null;
            $field && ! in_array($field, $columns, true) && $columns[$i] = $field;
        }
        if (! in_array('code', $columns, true)) {
            return ['rows' => [], 'errors' => 1, 'warnings' => 0, 'missing' => ['Kolom Kode tidak ditemukan di baris pertama.']];
        }

        $items = Item::withSum(['movements as on_hand' => fn ($q) => $q->where('date', '<=', $date)], 'qty')->get()
            ->keyBy(fn (Item $i) => self::key($i->code));
        $seen = [];
        $rows = [];
        foreach (array_slice($sheet, 1, null, true) as $line => $cells) {
            $raw = [];
            foreach ($columns as $i => $field) {
                $raw[$field] = $cells[$i] ?? null;
            }
            if (array_filter($raw, fn ($v) => $v !== null) === []) {
                continue; // a blank row
            }
            $rows[] = self::row($company, $line, $raw, $items, $seen);
        }

        return [
            'rows' => $rows, 'missing' => [],
            'errors' => count(array_filter($rows, fn ($r) => $r['errors'])),
            'warnings' => count(array_filter($rows, fn ($r) => $r['warnings'])),
        ];
    }

    private static function row(Company $company, int $line, array $raw, $items, array &$seen): array
    {
        $errors = $warnings = [];
        $code = preg_replace('/\s+/', ' ', mb_strtoupper(trim((string) $raw['code'])));
        $key = self::key($code);
        $item = $items[$key] ?? null;

        if ($code === '') {
            $errors[] = 'Kode kosong.';
        } elseif (isset($seen[$key])) {
            $errors[] = "Kode sama dengan baris {$seen[$key]}.";
        } else {
            $seen[$key] = $line;
        }

        $v = [];
        foreach (self::NUMBERS as $field) {
            $v[$field] = self::number($raw[$field] ?? null);
            if ($v[$field] === false || ($field !== 'stock' && ($v[$field] ?? 0) < 0)) {
                $errors[] = self::COLUMNS[$field].' bukan angka positif: "'.$raw[$field].'".';
                $v[$field] = null;
            }
        }
        if (mb_strtolower(trim((string) ($raw['to_count'] ?? ''))) === 'ya' && $v['stock'] === null) {
            $errors[] = 'Perlu dihitung, tapi Stok fisik kosong: isi hasil hitung (0 bila habis).';
        }
        $kind = self::kind($raw['kind'] ?? null, $code, $company, $item);
        if ($kind === false) {
            $errors[] = 'Jenis harus '.implode(', ', Item::KINDS).'.';
            $kind = $item->kind ?? 'goods';
        }
        $name = trim((string) ($raw['name'] ?? ''));
        if ($name === '' && ! $item) {
            $errors[] = 'Nama kosong untuk barang baru.';
        }
        $unit = trim((string) ($raw['unit'] ?? ''));
        $packUnit = mb_strtolower(trim((string) ($raw['pack_unit'] ?? '')));
        if ($packUnit !== '' && ($v['pack_size'] ?? 0) <= 1) {
            $errors[] = 'Isi per satuan beli harus lebih dari 1 untuk satuan beli "'.$packUnit.'".';
        }

        // what the item becomes: a blank cell keeps the current value (or the default for a new item)
        $new = [
            'name' => $name !== '' ? $name : $item?->name,
            'kind' => $kind,
            'unit' => $unit !== '' ? mb_strtolower($unit) : ($item->unit ?? 'pcs'),
            'buy_price' => $v['buy_price'] ?? $item?->buy_price ?? 0.0,
            'sell_price' => $v['sell_price'] ?? $item?->sell_price ?? 0.0,
            'min_stock' => $v['min_stock'] ?? $item?->min_stock ?? 0.0,
            'pack_unit' => $packUnit !== '' ? $packUnit : $item?->pack_unit,
            'pack_size' => $packUnit !== '' ? $v['pack_size'] : $item?->pack_size,
        ];
        $changes = $item ? array_keys(array_filter($new, fn ($value, $field) => $value != $item->{$field}, ARRAY_FILTER_USE_BOTH)) : [];

        $onHand = (float) ($item->on_hand ?? 0);
        if (($v['stock'] ?? 0) < 0) {
            // a minus the system already has passes unchanged (a re-run); any other minus count is wrong
            $item && $v['stock'] == $onHand
                ? $warnings[] = 'Stok sistem minus ('.$v['stock'].'): isi hasil hitung fisik.'
                : $errors[] = 'Stok fisik tidak boleh minus.';
            $v['stock'] = null;
        }
        $diff = $v['stock'] === null ? 0.0 : round($v['stock'] - $onHand, 4);
        if ($kind === 'service' && $v['stock']) {
            $errors[] = 'Jasa tidak punya stok: kosongkan Stok fisik.';
            $diff = 0.0;
        }
        if ($new['buy_price'] > 0 && $new['sell_price'] > 0 && $new['buy_price'] > $new['sell_price']) {
            $warnings[] = 'Harga beli lebih tinggi dari harga jual: harga beli per pak/dus sedangkan jual per pcs?';
        }
        if ($diff > 0 && $new['buy_price'] == 0) {
            $warnings[] = 'Tanpa harga beli: stok masuk dengan HPP Rp 0 sampai ada pembelian.';
        }

        return [
            'line' => $line, 'code' => $code, 'itemId' => $item?->id, 'action' => ! $item ? 'new' : ($changes || $diff != 0 ? 'update' : 'same'),
            'changes' => array_map(fn ($f) => self::COLUMNS[$f], $changes),
            'onHand' => $item ? $onHand : null, 'stock' => $v['stock'], 'diff' => $diff,
            'errors' => $errors, 'warnings' => $warnings,
        ] + $new;
    }

    /** null for a blank cell, false for text that is no number. Text in the Indonesian style: "Rp 1.250.000,50". */
    private static function number(mixed $value): float|false|null
    {
        if ($value === null || is_float($value) || is_int($value)) {
            return $value === null ? null : (float) $value;
        }
        $text = preg_replace('/^rp\.?|\s/i', '', trim((string) $value));
        if ($text === '' || $text === '-') {
            return null;
        }
        $text = str_contains($text, ',') ? str_replace(',', '.', str_replace('.', '', $text)) // 1.250,5
            : (preg_match('/^\d{1,3}(\.\d{3})+$/', $text) ? str_replace('.', '', $text) : $text); // 1.250.000, else 12.5

        return is_numeric($text) ? (float) $text : false;
    }

    /** A Jenis cell: the Bahasa label or the key; blank = the item's kind, else SV- codes are services, else the company's default. */
    private static function kind(mixed $value, string $code, Company $company, ?Item $item): string|false
    {
        $text = mb_strtolower(trim((string) $value));
        if ($text === '') {
            return $item->kind ?? (str_starts_with($code, 'SV-') ? 'service' : ($company->code === Company::WORKSHOP ? 'part' : 'goods'));
        }
        foreach (Item::KINDS as $key => $label) {
            if ($text === $key || $text === mb_strtolower($label)) {
                return $key;
            }
        }

        return false;
    }

    /** Write a file that checked clean: create/update the items and post each count difference. Returns [created, updated, moved]. */
    public static function apply(Company $company, array $checked, string $date, string $note): array
    {
        return DB::transaction(function () use ($company, $checked, $date, $note) {
            $counts = [0, 0, 0];
            foreach ($checked['rows'] as $r) {
                if ($r['action'] === 'same') {
                    continue;
                }
                $fields = array_intersect_key($r, array_flip(['name', 'kind', 'unit', 'buy_price', 'sell_price', 'min_stock', 'pack_unit', 'pack_size']));
                $item = $r['itemId'] ? tap(Item::findOrFail($r['itemId']))->update($fields) : Item::create(['company_id' => $company->id, 'code' => $r['code']] + $fields);
                $counts[$r['itemId'] ? 1 : 0]++;
                if ($r['diff'] != 0 && Stock::post($item, $date, $r['diff'], $r['buy_price'], 'opening', null, $note)) {
                    $counts[2]++;
                }
            }

            return $counts;
        });
    }
}
