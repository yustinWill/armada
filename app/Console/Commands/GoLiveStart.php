<?php

namespace App\Console\Commands;

use App\Models\Company;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Go-live: an empty database's three companies, the owner's login and the periods, with none of the sample data DatabaseSeeder
 * brings. Everything else comes from the golive:* imports. Runbook: docs/golive/LARK_BENGKEL_KANTIN.md.
 */
class GoLiveStart extends Command
{
    protected $signature = 'golive:start {--owner= : the owner\'s login email}
        {--period=* : code|name|first day|last day, once per period (the same in every company)}';

    protected $description = 'Go-live: companies, owner login and periods on an empty database';

    private const COMPANIES = [[Company::HAULING, 'Armada Hauling', 'Hauling'], [Company::WORKSHOP, 'Bengkel WSTA', 'Bengkel'], [Company::KANTIN, 'Kantin', 'Kantin']];

    public function handle(): int
    {
        if (Company::exists()) {
            return $this->fail('Database ini sudah berisi perusahaan: golive:start hanya untuk database kosong.');
        }
        $periods = array_map(fn ($p) => explode('|', $p), $this->option('period'));
        $bad = array_filter($periods, fn ($p) => count($p) !== 4 || ! strtotime($p[2]) || ! strtotime($p[3]) || $p[2] > $p[3]);
        $email = (string) $this->option('owner');
        if (! filter_var($email, FILTER_VALIDATE_EMAIL) || ! $periods || $bad) {
            return $this->fail('Isi --owner=<email> dan --period="kode|nama|YYYY-MM-DD|YYYY-MM-DD", sekali per periode.');
        }
        $password = (string) $this->secret('Kata sandi pemilik (minimal 8 karakter)');
        if (strlen($password) < 8) {
            return $this->fail('Kata sandi minimal 8 karakter.');
        }

        DB::transaction(function () use ($periods, $email, $password) {
            foreach (self::COMPANIES as [$code, $name, $short]) {
                $company = Company::create(['code' => $code, 'name' => $name, 'short' => $short]);
                foreach ($periods as [$periodCode, $periodName, $from, $to]) {
                    $company->periods()->create(['code' => $periodCode, 'name' => $periodName, 'starts_on' => $from, 'ends_on' => $to]);
                }
            }
            User::create(['email' => $email, 'name' => 'Pemilik', 'password' => $password, 'is_owner' => true]);
        });
        $this->info('Tiga perusahaan, '.count($periods).' periode dan login pemilik dibuat. Tambah pengguna lain di /pengguna.');

        return self::SUCCESS;
    }
}
