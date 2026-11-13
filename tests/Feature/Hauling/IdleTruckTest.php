<?php

namespace Tests\Feature\Hauling;

use App\Models\Hauling\Truck;
use App\Services\Hauling\TruckProfit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** A truck that doesn't run still costs its leasing (user, 2026-11-13): an own one counts, a partner's waits on the owner. */
class IdleTruckTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    public function test_an_idle_own_truck_counts_its_leasing_and_an_idle_partner_truck_does_not_yet(): void
    {
        $this->world();
        $own = Truck::create(['company_id' => $this->hl->id, 'code' => 'IDLE-1', 'leasing_per_period' => 2900000, 'leasing_left' => 0, 'dp_per_period' => 0, 'dp_left' => 0, 'active' => true]);
        $partner = Truck::create(['company_id' => $this->hl->id, 'code' => 'IDLE-2', 'partner_id' => $this->partner->id, 'leasing_per_period' => 1000000, 'leasing_left' => 0, 'dp_per_period' => 0, 'dp_left' => 0, 'active' => true]);
        $sold = Truck::create(['company_id' => $this->hl->id, 'code' => 'IDLE-3', 'leasing_per_period' => 500000, 'leasing_left' => 0, 'dp_per_period' => 0, 'dp_left' => 0, 'active' => false]);

        $rows = TruckProfit::forPeriod($this->sep);
        $this->assertSame([0, -2900000.0], [$rows[$own->id]['trips'], $rows[$own->id]['profit']]);
        $this->assertArrayNotHasKey($partner->id, $rows->all());
        $this->assertArrayNotHasKey($sold->id, $rows->all());
    }
}
