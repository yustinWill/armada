<?php

namespace Tests\Feature\Hauling;

use App\Models\Company;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\Rate;
use App\Models\Hauling\Route;
use App\Models\Hauling\Slip;
use App\Models\Hauling\TankCheck;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\ImportRef;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\PendingCommand;
use Tests\TestCase;

/** The Lark Hauling history import (user, 2026-11-03), on a base shaped like the real Sept P2 export. */
class LarkImportTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    private string $file;

    protected function setUp(): void
    {
        parent::setUp();
        $this->world();
        User::create(['name' => 'Admin', 'email' => 'h@test', 'password' => 'x']);
        $this->file = tempnam(sys_get_temp_dir(), 'lark').'.json';
        file_put_contents($this->file, json_encode($this->base()));
    }

    /** Lark's typed-in values only, with the cases the real bases have: a DO on two trips, a 1.921 kg typo, a trip with no fuel row, Master Mobil spelling a truck differently from its trips. */
    private function base(): array
    {
        $trip = fn ($id, $do, $date, $truck, $kg) => ['id' => $id, 'do' => $do, 'skb' => $do, 'date' => $date, 'route' => 'RTS-A', 'truck' => $truck, 'driver' => 'D-ARN', 'kg' => $kg, 'rate' => 1820];

        return [
            'base' => 'Houling September Periode 2', 'token' => 'TOKEN1', 'zone' => 'Asia/Jakarta',
            'pits' => [['id' => 'p1', 'code' => 'TB-A', 'name' => 'Tambang A']], 'ports' => [['id' => 'l1', 'code' => 'PB-PLB', 'name' => 'Pelabuhan']],
            'routes' => [['id' => 'r1', 'code' => 'RTS-A', 'pit' => 'TB-A', 'port' => 'PB-PLB', 'km' => 59]],
            'liters' => [['id' => 'v1', 'route' => 'RTS-A', 'liters' => 57]],
            'trucks' => [['id' => 'm1', 'code' => 'AL 11', 'owner' => 'TUNAS ABADI'], ['id' => 'm2', 'code' => 'BR02', 'owner' => 'TUNAS ABADI']],
            'drivers' => [['id' => 'd1', 'code' => 'D-ARN', 'name' => 'ARIN', 'phone' => null]],
            'wages' => [['id' => 'w1', 'route' => 'RTS-A', 'truck' => 'AL 11', 'amount' => 200000], ['id' => 'w2', 'route' => 'RTS-A', 'truck' => 'BR 02', 'amount' => 200000]],
            'prices' => [['id' => 'h1', 'place' => 'PELABUHAN', 'price' => 25525], ['id' => 'h2', 'place' => 'WSTA', 'price' => 30000]],
            'trips' => [
                $trip('t1', '37', '2026-09-15', 'AL 11', 25810), $trip('t2', '71', '2026-09-17', 'AL 11', 30490),
                $trip('t3', '71', '2026-09-30', 'BR 02', 27030), $trip('t4', '1921', '2026-09-25', 'BR 02', 1921), $trip('t5', '575', '2026-09-30', 'AL 11', 24250),
            ],
            'fuel' => [
                ['id' => 'f1', 'do' => '37', 'place' => 'PELABUHAN', 'liters' => 57, 'time' => null], ['id' => 'f2', 'do' => '71', 'place' => 'PELABUHAN', 'liters' => 57, 'time' => null],
                ['id' => 'f3', 'do' => '1921', 'place' => 'WSTA', 'liters' => 40, 'time' => null],
            ],
        ];
    }

    private function import(bool $apply = false): PendingCommand
    {
        return $this->artisan('golive:import-lark-hauling', ['files' => [$this->file], '--customer' => 'C1', '--user' => User::first()->id, '--start' => '2026-10-01'] + ($apply ? ['--apply' => true] : []));
    }

    public function test_a_dry_run_lists_lark_entry_errors_and_writes_nothing(): void
    {
        $this->import()->expectsOutputToContain('NO DO dipakai 2 ritase')->expectsOutputToContain('Tonase hanya 1921 kg')
            ->expectsOutputToContain('Ritase tanpa baris Solar')->expectsOutputToContain('Master Mobil menulis "BR02", ritase "BR 02"')->expectsOutputToContain('Uji coba saja')->assertSuccessful();
        $this->assertSame(0, Trip::withoutGlobalScopes()->count());
    }

    public function test_apply_matches_lark_and_keeps_history_out_of_slips_invoices_and_claims(): void
    {
        $this->import(true)->assertSuccessful();

        // Lark's formula: JARAK × Upah Angkut × ton, per trip
        $trips = Trip::withoutGlobalScopes()->where('source', 'lark')->get();
        $this->assertCount(5, $trips);
        $this->assertEqualsWithDelta(59 * 1820 * (25810 + 30490 + 27030 + 1921 + 24250) / 1000, $trips->sum('income'), 0.01);
        $this->assertSame([200000.0], $trips->pluck('wage')->unique()->values()->all());
        $route = Route::withoutGlobalScopes()->where('code', 'RTS-A')->sole();
        $this->assertSame([59.0, 57.0, 200000.0], [$route->km, $route->standard_liters, $route->default_wage]);

        // fuel: DO 37 → port claim; DO 1921 → WSTA claim; DO 71 is on two trips, so its 57 L is left out
        $claims = FuelClaim::withoutGlobalScopes()->orderBy('date')->get();
        $this->assertSame([[57.0, 0.0, 'approved'], [0.0, 40.0, 'approved']], $claims->map(fn ($c) => [$c->port_liters, $c->wsta_liters, $c->status])->all());
        $this->assertEqualsWithDelta(57 * 25525, $claims[0]->amount, 0.01);

        $this->assertSame(['BR 02'], Truck::withoutGlobalScopes()->where('code', 'like', 'BR%')->pluck('code')->all(), 'one truck, spelled as the trips spell it');

        // every truck starts the estimate from 0 L on go-live day
        $this->assertSame(4, TankCheck::withoutGlobalScopes()->whereDate('date', '2026-10-01')->where('liters', 0)->count()); // T1, T2, AL 11, BR 02

        // settled in Lark: never slipped, billed or offered to a new claim again
        app()->instance(Company::CURRENT, $this->hl);
        $this->assertSame(0, Slip::generate($this->sep));
        $this->assertSame(0, Invoice::generate($this->sep));
        $this->assertTrue(Trip::where('source', 'lark')->whereNull('slip_id')->whereNull('invoice_id')->count() === 5);

        // traceable and re-runnable
        $this->assertSame('t1', ImportRef::where('model_type', (new Trip)->getMorphClass())->where('model_id', $trips->firstWhere('do_number', '37')->id)->value('record_id'));
        $this->import(true)->expectsOutputToContain('sudah diimpor sebelumnya')->assertSuccessful();
        $this->assertSame(1, Rate::withoutGlobalScopes()->where('rate_ton_km', 1820)->count()); // Lark's Upah Angkut, the contract a new surat tugas needs
        $this->assertSame(5, Trip::withoutGlobalScopes()->count());
        $this->assertSame(2, FuelClaim::withoutGlobalScopes()->count());
    }

    public function test_unknown_codes_and_dates_on_or_after_go_live_are_errors(): void
    {
        $base = $this->base();
        $base['trips'][] = ['id' => 't9', 'do' => '9', 'skb' => '9', 'date' => '2026-10-02', 'route' => 'RTS-X', 'truck' => 'AL 11', 'driver' => 'D-ARN', 'kg' => 25000, 'rate' => 1820];
        file_put_contents($this->file, json_encode($base));

        $this->import(true)->expectsOutputToContain('Rute RTS-X tidak ada')->expectsOutputToContain('tidak sebelum tanggal mulai')->assertFailed();
        $this->assertSame(0, Trip::withoutGlobalScopes()->count());
    }
}
