<?php

namespace App\Console\Commands;

use App\Services\LarkStockSheet;
use Illuminate\Console\Command;

/**
 * Go-live (user, 2026-11-04): the Bengkel or Kantin count sheet from Lark. Items, prices and Lark's stock in the columns
 * golive:import-items reads; items whose Lark stock can't be trusted come first, marked "Perlu dihitung" with the
 * reason and "Stok fisik" blank to fill in from the count.
 */
class GoLiveLarkStockSheet extends Command
{
    protected $signature = 'golive:lark-stock-sheet {latest : the newest base, from docs/golive/lark_base_extract.js}
        {previous? : the base before it, to check its close against the newest opening}
        {--out= : the .csv to write}';

    protected $description = 'Go-live: Bengkel/Kantin items, prices and Lark stock as a count sheet for golive:import-items';

    public function handle(): int
    {
        $read = fn (?string $f) => $f === null ? null : (is_file($f) ? json_decode((string) file_get_contents($f), true) : false);
        [$latest, $previous] = [$read($this->argument('latest')), $read($this->argument('previous'))];
        $out = (string) $this->option('out');
        if (! isset($latest['tables']['Stock'], $latest['tables']['Master Barang']) || $previous === false || ! $out) {
            return $this->fail('Beri hasil lark_base_extract.js (Bengkel atau Kantin), opsional base sebelumnya, dan --out=<berkas.csv>.');
        }

        $rows = LarkStockSheet::rows($latest, $previous);
        $cell = fn ($v) => is_float($v) || is_int($v) ? str_replace('.', ',', (string) round($v, 4)) : $v; // decimal comma: Excel in Bahasa and the import both read it
        $fh = fopen($out, 'w');
        fwrite($fh, "\xEF\xBB\xBF");
        fputcsv($fh, LarkStockSheet::HEADERS, ';', '"', '');
        foreach ($rows as $r) {
            fputcsv($fh, array_map($cell, array_values($r)), ';', '"', '');
        }
        fclose($fh);

        $marked = array_filter($rows, fn ($r) => $r['Perlu dihitung']);
        $reasons = collect($marked)->flatMap(fn ($r) => explode('; ', $r['Alasan']))->map(fn ($w) => preg_replace('/ \(.*$/', '', $w))->countBy()->sortDesc();
        $this->line(sprintf('%s: %d barang, %d perlu dihitung. %s', $latest['base'], count($rows), count($marked), $reasons->map(fn ($n, $w) => "{$w}: {$n}")->join(' · ')));
        $this->info("Ditulis ke {$out}. Isi Stok fisik yang kosong dari hitungan, lalu: php artisan golive:import-items {$out} --company=<WS|KT> --date=<tanggal hitung>");

        return self::SUCCESS;
    }
}
