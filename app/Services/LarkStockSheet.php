<?php

namespace App\Services;

use Illuminate\Support\Collection;

/**
 * Bengkel and Kantin go-live (user, 2026-11-04): the items, prices and stock of a Lark base (lark_base_extract.js),
 * as the sheet golive:import-items reads, with every item whose Lark stock can't be trusted marked to count.
 *
 * Stock is Lark's own formula, Stock Akhir = Stock Barang Awal + Purchase QTY − Sales QTY (per Kode Barang). An item is
 * marked when that comes out negative, when it was sold or bought but has no Stock row, when its code is not in
 * Master Barang, when Master Barang lists it twice, or when the base's opening differs from the previous base's close.
 * A marked item's "Stok fisik" is left blank, so the import changes no stock for it until it is counted.
 */
class LarkStockSheet
{
    public const HEADERS = ['Kode', 'Nama', 'Harga beli', 'Harga jual', 'Stok minimum', 'Stok fisik', 'Perlu dihitung', 'Alasan',
        'Lark akhir periode lalu', 'Lark awal', 'Masuk', 'Keluar', 'Lark akhir'];

    /** @return list<array<string, mixed>> one row per item, marked ones first */
    public static function rows(array $latest, ?array $previous = null): array
    {
        $now = self::roll($latest['tables']);
        $before = $previous ? self::roll($previous['tables'])['end'] : null;
        $names = collect($latest['tables']['Master Barang']['rows'])->filter(fn ($r) => $r['Kode Barang'])->groupBy(fn ($r) => ItemImport::key($r['Kode Barang']));
        $prices = collect($latest['tables']['Master Harga Barang']['rows'])->filter(fn ($r) => $r['Kode Barang'])->keyBy(fn ($r) => ItemImport::key($r['Kode Barang']));

        $byName = $names->mapWithKeys(fn ($rows, $key) => [ItemImport::key((string) $rows->first()['Nama Barang']) => $rows->first()['Kode Barang']]);
        $codes = $names->keys()->concat(array_keys($now['end']))->unique();
        $rows = $codes->map(function (string $key) use ($names, $prices, $now, $before, $byName) {
            $master = $names[$key] ?? collect();
            $end = $now['end'][$key] ?? null;
            $service = str_starts_with($key, 'SV-');
            $why = array_filter([
                ! $service && $end !== null && $end < 0 ? 'stok Lark minus' : null,
                ! $service && $end !== null && ! isset($now['open'][$key]) ? 'terjual/dibeli tapi tak ada di tabel Stock' : null,
                $master->isEmpty() ? 'kode tak ada di Master Barang'.(isset($byName[$key]) ? " (namanya sama dengan {$byName[$key]})" : '') : null,
                $master->count() > 1 ? "kode dua kali di Master Barang ({$master->pluck('Nama Barang')->unique()->join(' / ')})" : null,
                ! $service && $before !== null && abs(($before[$key] ?? 0) - ($now['open'][$key] ?? 0)) > 0.001 ? 'awal periode ≠ akhir periode lalu' : null,
            ]);
            $price = $prices[$key] ?? null;

            return [
                'Kode' => $master->first()['Kode Barang'] ?? $now['spelled'][$key] ?? $key, 'Nama' => $master->first()['Nama Barang'] ?? null,
                'Harga beli' => $price['Harga Beli'] ?? null, 'Harga jual' => $price['Harga Jual'] ?? null, 'Stok minimum' => $price['Stock Minimum'] ?? null,
                'Stok fisik' => $service || $why ? null : ($end ?? 0),
                'Perlu dihitung' => $why ? 'Ya' : null, 'Alasan' => implode('; ', $why) ?: null,
                'Lark akhir periode lalu' => $service || $before === null ? null : ($before[$key] ?? 0),
                'Lark awal' => $service ? null : ($now['open'][$key] ?? null), 'Masuk' => $now['in'][$key] ?? null, 'Keluar' => $now['out'][$key] ?? null,
                'Lark akhir' => $service ? null : $end,
            ];
        });

        return $rows->sortBy(fn ($r) => [$r['Perlu dihitung'] ? 0 : 1, $r['Kode']])->values()->all();
    }

    /** Lark's Stock Akhir per item code: open (Stock Barang Awal) + in (Purchase QTY) − out (Sales QTY). */
    private static function roll(array $tables): array
    {
        $sum = fn (array $rows, string $qty) => collect($rows)->filter(fn ($r) => $r['Kode Barang'])
            ->groupBy(fn ($r) => ItemImport::key($r['Kode Barang']))->map(fn (Collection $g) => (float) $g->sum($qty))->all();
        $open = $sum($tables['Stock']['rows'], 'Stock Barang Awal');
        $in = $sum($tables['Purchase']['rows'], 'QTY');
        $out = $sum($tables['Perhitungan Sales']['rows'], 'QTY');
        $spelled = collect([...$tables['Stock']['rows'], ...$tables['Purchase']['rows'], ...$tables['Perhitungan Sales']['rows']])
            ->pluck('Kode Barang')->filter()->mapWithKeys(fn ($c) => [ItemImport::key($c) => trim($c)])->all(); // as Lark wrote it
        $end = [];
        foreach (array_unique([...array_keys($open), ...array_keys($in), ...array_keys($out)]) as $key) {
            $end[$key] = ($open[$key] ?? 0) + ($in[$key] ?? 0) - ($out[$key] ?? 0);
        }

        return compact('open', 'in', 'out', 'end', 'spelled');
    }
}
