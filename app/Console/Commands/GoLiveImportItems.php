<?php

namespace App\Console\Commands;

use App\Models\Company;
use App\Services\ItemImport;
use App\Support\BusinessTime;
use App\Support\Spreadsheet;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use InvalidArgumentException;

/**
 * One-time go-live load of a company's items from the Lark export (user, 2026-10-30: not a feature after go-live).
 * A dry run by default: every row is checked and the problems listed; --apply writes, and only a file with no errors.
 */
class GoLiveImportItems extends Command
{
    protected $signature = 'golive:import-items {file : the Lark export, .xlsx or .csv}
        {--company= : WS or KT}
        {--date= : the date of the physical count (default today)}
        {--apply : write it; without this nothing is saved}';

    protected $description = 'Go-live: load parts, services and kantin goods (prices and counted stock) from the Lark export';

    public function handle(): int
    {
        $company = Company::whereIn('code', [Company::WORKSHOP, Company::KANTIN])->where('code', mb_strtoupper((string) $this->option('company')))->first();
        if (! $company) {
            return $this->fail('Pilih --company=WS atau --company=KT.');
        }
        $date = $this->option('date') ?? BusinessTime::today()->toDateString();
        if (! strtotime($date) || $date > BusinessTime::today()->toDateString()) {
            return $this->fail("Tanggal hitung {$date} tidak valid atau di masa depan.");
        }
        $file = (string) $this->argument('file');
        try {
            $sheet = is_file($file) ? Spreadsheet::read($file, pathinfo($file, PATHINFO_EXTENSION)) : throw new InvalidArgumentException("Berkas {$file} tidak ada.");
        } catch (InvalidArgumentException $e) {
            return $this->fail($e->getMessage());
        }

        app()->instance(Company::CURRENT, $company); // the company scope, as a request to /{company} would bind it
        $checked = ItemImport::check($company, $sheet, $date);
        foreach ($checked['missing'] as $m) {
            $this->error($m);
        }
        $flagged = array_filter($checked['rows'], fn ($r) => $r['errors'] || $r['warnings']);
        if ($flagged) {
            $this->table(['Baris', 'Kode', 'Nama', 'Masalah'], array_map(fn ($r) => [
                $r['line'], $r['code'], $r['name'] ?? '–',
                implode("\n", [...array_map(fn ($m) => "ERROR: {$m}", $r['errors']), ...array_map(fn ($m) => "cek: {$m}", $r['warnings'])]),
            ], $flagged));
        }
        $count = fn ($a) => count(array_filter($checked['rows'], fn ($r) => $r['action'] === $a));
        $moves = count(array_filter($checked['rows'], fn ($r) => $r['diff'] != 0 && ! $r['errors']));
        $this->line(sprintf('%s · %d baris: %d baru, %d diubah, %d sama, %d stok disesuaikan per %s.',
            $company->name, count($checked['rows']), $count('new'), $count('update'), $count('same'), $moves, $date));
        $this->line("{$checked['errors']} error, {$checked['warnings']} perlu dicek.");

        if ($checked['errors']) {
            return $this->fail('Ada error: perbaiki di Excel lalu jalankan lagi. Belum ada yang disimpan.');
        }
        if (! $this->option('apply')) {
            $this->info('Uji coba saja, belum ada yang disimpan. Jalankan lagi dengan --apply untuk menyimpan.');

            return self::SUCCESS;
        }
        [$created, $updated, $moved] = ItemImport::apply($company, $checked, $date, 'Impor Lark '.basename($file));
        $this->info("Tersimpan: {$created} barang baru, {$updated} diubah, {$moved} stok disesuaikan per ".Carbon::parse($date)->translatedFormat('j M Y').'.');

        return self::SUCCESS;
    }
}
