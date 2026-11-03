<?php

namespace App\Console\Commands;

use App\Models\Company;
use App\Models\Contact;
use App\Models\User;
use App\Services\Hauling\LarkImport;
use App\Support\BusinessTime;
use Illuminate\Console\Command;

/**
 * One-time go-live load of the Lark Hauling history (user, 2026-11-03): masters, trips and their fuel, then a 0 L tank
 * check per truck on the start date. A dry run by default; --apply writes, and only a set with no errors. Runbook and
 * field mapping: docs/golive/LARK_HAULING.md.
 */
class GoLiveImportLarkHauling extends Command
{
    protected $signature = 'golive:import-lark-hauling {files* : one JSON per Lark base, from docs/golive/lark_hauling_extract.js}
        {--customer= : the code of the contact billed for these trips (Lark has none)}
        {--user= : the id of the user recorded as making the claims and tank checks}
        {--start= : the go-live day: history must be before it; every truck gets a 0 L tank check on it}
        {--detail : also list Pendapatan per truk × rute, to set beside Lark\'s Report Houling}
        {--apply : write it; without this nothing is saved}';

    protected $description = 'Go-live: load the Lark Hauling history (masters, ritase, solar) and start the fuel estimate from zero';

    public function handle(): int
    {
        $company = Company::where('code', Company::HAULING)->firstOrFail();
        $customer = Contact::where('code', (string) $this->option('customer'))->where('is_customer', true)->first();
        $user = User::find($this->option('user'));
        $start = (string) $this->option('start');
        if (! $customer || ! $user || ! strtotime($start) || $start > BusinessTime::today()->toDateString()) {
            return $this->fail('Isi --customer=<kode pelanggan>, --user=<id pengguna> dan --start=<YYYY-MM-DD, tidak di masa depan>.');
        }
        $files = [];
        foreach ($this->argument('files') as $file) {
            $files[basename($file)] = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
        }

        app()->instance(Company::CURRENT, $company); // the company scope, as a request to /HL would bind it
        $import = new LarkImport($company, $customer, $user, $start);
        $checked = $import->check($files);
        if ($checked['problems']) {
            $this->table(['Base', 'Baris', '', 'Masalah'], $checked['problems']);
        }
        $rp = fn ($v) => 'Rp '.number_format($v, 2, ',', '.');
        foreach ($checked['bases'] as $b) {
            $t = LarkImport::totals($b, (bool) $this->option('detail'));
            $this->line(sprintf('%s (%s – %s): %d ritase, %s ton, Pendapatan %s, upah %s, solar %s L (%s)%s',
                $b['name'], $b['from'] ?? '–', $b['to'] ?? '–', $t['trips'], number_format($t['tonnes'], 2, ',', '.'), $rp($t['income']),
                $rp($t['wages']), number_format($t['liters'], 0, ',', '.'), $rp($t['fuel']), $b['done'] ? " · {$b['done']} baris sudah diimpor sebelumnya" : ''));
            if (isset($t['cells'])) {
                $this->table(['Truk | rute', 'Pendapatan'], collect($t['cells'])->map(fn ($v, $k) => [$k, $rp($v)])->values()->all());
            }
        }
        $this->line("{$checked['errors']} error, ".(count($checked['problems']) - $checked['errors']).' perlu dicek. Cocokkan Pendapatan tiap base dengan total Report Houling di Lark.');

        if ($checked['errors']) {
            return $this->fail('Ada error: perbaiki di Lark, ekspor ulang, lalu jalankan lagi. Belum ada yang disimpan.');
        }
        if (! $this->option('apply')) {
            $this->info('Uji coba saja, belum ada yang disimpan. Jalankan lagi dengan --apply untuk menyimpan.');

            return self::SUCCESS;
        }
        $n = $import->apply($checked);
        $off = 0;
        foreach (array_filter($checked['bases'], fn ($b) => ! $b['done']) as $b) { // a fresh base: what is now in armada against what was read from Lark, per truk × rute
            $want = collect(LarkImport::totals($b, true)['cells']);
            $have = LarkImport::inArmada($b['token']);
            $off += $want->filter(fn ($v, $k) => abs($v - ($have[$k] ?? 0)) > 0.01)->count();
        }
        $this->info("Tersimpan: {$n['trips']} ritase, {$n['claims']} klaim solar, {$n['checks']} cek tangki 0 L per {$start}.");

        return $off ? $this->fail("{$off} sel truk × rute berbeda dari Lark; periksa sebelum dipakai.") : self::SUCCESS;
    }
}
