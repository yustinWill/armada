<?php

namespace Tests\Feature\Hauling;

use App\Models\Hauling\Settlement;
use App\Models\Hauling\Truck;
use App\Services\Hauling\TruckProfit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** A truck that doesn't run still costs its leasing (user, 2026-11-13/14): an own one in Laba Rugi, a partner's in their settlement. */
class IdleTruckTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    public function test_an_idle_truck_counts_its_leasing_and_a_partner_bears_theirs(): void
    {
        $this->world();
        $own = Truck::create(['company_id' => $this->hl->id, 'code' => 'IDLE-1', 'leasing_per_period' => 2900000, 'leasing_left' => 29000000, 'dp_per_period' => 0, 'dp_left' => 0, 'active' => true]);
        $partner = Truck::create(['company_id' => $this->hl->id, 'code' => 'IDLE-2', 'partner_id' => $this->partner->id, 'leasing_per_period' => 1000000, 'leasing_left' => 10000000, 'dp_per_period' => 0, 'dp_left' => 0, 'active' => true]);
        $sold = Truck::create(['company_id' => $this->hl->id, 'code' => 'IDLE-3', 'leasing_per_period' => 500000, 'leasing_left' => 5000000, 'dp_per_period' => 0, 'dp_left' => 0, 'active' => false]);

        $rows = TruckProfit::forPeriod($this->sep);
        $this->assertSame([0, -2900000.0], [$rows[$own->id]['trips'], $rows[$own->id]['profit']]);
        $this->assertSame([0, -1000000.0], [$rows[$partner->id]['trips'], $rows[$partner->id]['profit']]);
        $this->assertArrayNotHasKey($sold->id, $rows->all()); // inactive: sold, no leasing here any more

        // the partner's settlement bears the idle truck's leasing
        Settlement::generate($this->sep);
        $line = collect(Settlement::where('partner_id', $this->partner->id)->sole()->lines)->firstWhere('truck_id', $partner->id);
        $this->assertSame(-1000000.0, (float) $line['profit']);
    }
}
