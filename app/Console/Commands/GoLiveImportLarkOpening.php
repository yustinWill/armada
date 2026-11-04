<?php

namespace App\Console\Commands;

use App\Models\Company;
use App\Services\LarkOpening;
use App\Support\Spreadsheet;
use Illuminate\Console\Command;

/**
 * One-time go-live load of what Lark says is still open (user, 2026-11-04): Piutang and Hutang of Bengkel and Kantin, and
 * the staff's base pay from their sheet. A dry run by default; --apply writes, and only a set with no errors. Runbook:
 * docs/golive/LARK_BENGKEL_KANTIN.md.
 */
class GoLiveImportLarkOpening extends Command
{
    protected $signature = 'golive:import-lark-opening
        {bengkel : the newest Workshop base, from docs/golive/lark_base_extract.js}
        {bengkel-before : the Workshop base before it, which holds the carried invoices\' lines}
        {kantin : the newest Kantin base}
        {kantin-before : the Kantin base before it}
        {--staff= : the filled-in staff sheet (Kode; Nama; Gaji pokok; Perusahaan)}
        {--apply : write it; without this nothing is saved}';

    protected $description = 'Go-live: load the open Piutang, Hutang and staff base pay from Lark';

    public function handle(): int
    {
        $read = fn (string $f) => is_file($this->argument($f)) ? json_decode((string) file_get_contents($this->argument($f)), true) : null;
        $bases = array_map($read, ['bengkel', 'bengkel-before', 'kantin', 'kantin-before']);
        $sheet = (string) $this->option('staff');
        if (in_array(null, $bases, true) || ! is_file($sheet)) {
            return $this->fail('Beri keempat hasil lark_base_extract.js dan --staff=<lembar gaji yang sudah diisi>.');
        }
        [$bengkel, $bengkelBefore, $kantin, $kantinBefore] = $bases;
        $rp = fn ($v) => 'Rp '.number_format($v, 2, ',', '.');

        foreach ([$bengkel, $bengkelBefore, $kantin, $kantinBefore] as $b) {
            $t = LarkOpening::salesTotals($b);
            $this->line(sprintf('%s: Total Penjualan %s, Total Pembelian %s; ditagih dengan harga jasa yang diketik: %s', $b['base'], $rp($t['lark']), $rp($t['purchases']), $rp($t['billed'])));
        }

        [$wsAr, $wsAp, $problems] = LarkOpening::open($bengkel, $bengkelBefore);
        [$wsAr, $vehicles] = LarkOpening::billing($wsAr, $bengkel['tables'], LarkOpening::trucks());
        [$ktAr, $ktAp, $ktProblems] = LarkOpening::open($kantin, $kantinBefore);
        $rows = Spreadsheet::read($sheet, pathinfo($sheet, PATHINFO_EXTENSION));
        $head = array_shift($rows);
        [$staff, $staffProblems] = LarkOpening::staff(array_map(fn ($r) => collect($head)->mapWithKeys(fn ($h, $i) => [trim((string) $h) => $r[$i] ?? null])->all(), array_values($rows)));
        $problems = [...$problems, ...$vehicles, ...$ktProblems, ...$staffProblems];

        $byCustomer = collect($wsAr)->groupBy(fn ($r) => $r['owner'] ?? 'Armada Hauling')->map(fn ($g, $who) => [$who, $g->count(), $rp($g->sum('left'))])->sortByDesc(fn ($r) => (float) str_replace(['Rp ', '.', ','], ['', '', '.'], $r[2]))->values();
        $this->table(['Piutang Bengkel', 'Dokumen', 'Sisa'], $byCustomer->all());
        $this->table(['Hutang Bengkel', 'Faktur', 'Sisa'], collect($wsAp)->groupBy('supplier')->map(fn ($g, $who) => [$who, $g->count(), $rp($g->sum('left'))])->values()->all());
        $this->line(sprintf('Piutang Bengkel %s · Hutang Bengkel %s · Piutang Kantin %s (%d) · Hutang Kantin %s (%d) · gaji pokok %s per periode (%d orang)',
            $rp(collect($wsAr)->sum('left')), $rp(collect($wsAp)->sum('left')), $rp(collect($ktAr)->sum('left')), count($ktAr), $rp(collect($ktAp)->sum('left')), count($ktAp), $rp(collect($staff)->sum('pay')), count($staff)));

        if ($problems) {
            $this->table(['Di', 'Baris', '', 'Masalah'], $problems);
        }
        $errors = count(array_filter($problems, fn ($p) => $p[2] === 'error'));
        if ($errors) {
            return $this->fail("{$errors} error: perbaiki di Lark atau di lembar gaji, ekspor ulang, lalu jalankan lagi. Belum ada yang disimpan.");
        }
        if (! $this->option('apply')) {
            $this->info('Uji coba saja, belum ada yang disimpan. Jalankan lagi dengan --apply untuk menyimpan.');

            return self::SUCCESS;
        }

        $ws = Company::where('code', Company::WORKSHOP)->firstOrFail();
        $kt = Company::where('code', Company::KANTIN)->firstOrFail();
        app()->instance(Company::CURRENT, $ws);
        $a = LarkOpening::apply($ws, $wsAr, $wsAp, $bengkel['tables']);
        app()->instance(Company::CURRENT, $kt);
        $b = LarkOpening::apply($kt, $ktAr, $ktAp, $kantin['tables']);
        app()->forgetInstance(Company::CURRENT);
        $n = LarkOpening::applyStaff($staff);
        $this->info('Data master baru: '.($a['masters'] + $b['masters']).' pemasok, pelanggan, kendaraan dan orang.');
        $this->info("Tersimpan: Bengkel {$a['receivables']} piutang, {$a['payables']} hutang; Kantin {$b['receivables']} piutang, {$b['payables']} hutang; {$n} karyawan.");

        return self::SUCCESS;
    }
}
