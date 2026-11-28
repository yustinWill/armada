<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
use App\Models\User;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use App\Support\BusinessTime;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Page;
use Tests\Feature\Hauling\HaulingFixture;
use Tests\TestCase;

/** The Dasbor's truck board: on a trip, in the workshop, ready (idle long or not), switched off. */
class HaulingTruckStatusTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    public function test_each_truck_shows_what_it_is_doing_now(): void
    {
        Carbon::setTestNow('2026-10-20 08:00');
        $this->world();
        $c = ['company_id' => $this->hl->id];
        $idle = Truck::create($c + ['code' => 'T3', 'plate' => 'KT 3']);
        $off = Truck::create($c + ['code' => 'T4', 'active' => false]);
        Truck::create($c + ['code' => 'T5']); // never ran
        $stuck = Trip::issue(['date' => '2026-10-18', 'truck_id' => Truck::create($c + ['code' => 'T6'])->id, 'driver_id' => $this->driver->id,
            'route_id' => $this->route->id, 'customer_id' => $this->customer->id]); // out 2 days, no weights yet
        $this->trip($this->own, '2026-10-19');                             // done yesterday…
        $open = Trip::issue(['date' => '2026-10-20', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
            'route_id' => $this->route->id, 'customer_id' => $this->customer->id]); // …and out again today
        $this->trip($idle, '2026-10-15');                                  // 5 days idle
        $ws = Company::create(['code' => 'WS', 'name' => 'Bengkel', 'short' => 'Bengkel']);
        $vehicle = Vehicle::updateOrCreate(['company_id' => $ws->id, 'code' => 'T2'], ['type' => 'internal']);
        WorkOrder::withoutGlobalScopes()->create(['company_id' => $ws->id, 'number' => 'WO-1', 'vehicle_id' => $vehicle->id,
            'in_at' => BusinessTime::at('2026-10-19 14:00'), 'complaint' => 'Rem blong']);
        $user = User::create(['name' => 'Kepala', 'email' => 'h@test', 'password' => 'x']);
        $user->companies()->attach($this->hl, ['role' => 'kepala']);

        $this->actingAs($user)->get('/HL')->assertInertia(fn (Page $p) => $p->component('hauling/dashboard')->where('tolerance', 0.1)
            ->where('trucks', fn ($trucks) => collect($trucks)->map(fn ($t) => [$t['code'], $t['status'], $t['detail'], $t['since'], $t['idleLong']])->all() === [
                ['T1', 'trip', "{$open->number} · Pit → Port · sopir Sopir", '20 Okt', false],
                ['T2', 'workshop', 'WO-1 · Rem blong', '2026-10-19T06:00:00Z', false], // an instant: the browser shows it in the viewer's zone
                ['T3', 'idle', 'Jalan terakhir 5 hari lalu', null, true],
                ['T4', 'inactive', 'Tidak dipakai', null, false],
                ['T5', 'idle', 'Belum pernah jalan', null, false],
                ['T6', 'trip', "{$stuck->number} · Pit → Port · sopir Sopir", '18 Okt', false],
            ])
            // a surat tugas open 2 days or more is flagged; T1's, out today, is not
            ->where('trucks', fn ($trucks) => collect($trucks)->where('stuck', true)->pluck('code')->all() === ['T6'])
            ->where('trucks.0.trips', 1)->where('trucks.2.plate', 'KT 3')->where('trucks.1.own', false)
            // the laba's hover: pendapatan − each cost = laba, leasing included
            ->where('trucks.0.profitParts.leasing', 1000000)
            ->where('trucks', fn ($trucks) => collect($trucks)->every(fn ($t) => $t['profitParts'] === null
                ? $t['profit'] === null : abs($t['profitParts']['income'] - collect($t['profitParts'])->except('income')->sum() - $t['profit']) < 0.01)));
    }
}
