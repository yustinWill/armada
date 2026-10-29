<?php

namespace Tests\Feature\Hauling;

use App\Models\Hauling\Rate;
use App\Models\Hauling\Trip;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class TripTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    public function test_a_surat_tugas_copies_wage_advance_and_contract_and_a_weighed_trip_earns_km_times_rate_times_tonnes(): void
    {
        $this->world();
        $st = Trip::issue(['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id, 'route_id' => $this->route->id, 'customer_id' => $this->customer->id]);

        $this->assertSame('open', $st->status);
        $this->assertSame('ST-2609-0001', $st->number);
        $this->assertSame(150000.0, $st->wage);    // the truck's own rate on the route
        $this->assertSame(30000.0, $st->advance);  // 20%
        $this->assertSame(2000.0, $st->rate_ton_km);

        $st->update(['pit_kg' => 20100, 'destination_kg' => 20000]);
        $this->assertSame('done', $st->status);
        $this->assertSame(20000.0, $st->billed_kg);                // destination basis
        $this->assertSame(50 * 2000 * 20.0, $st->income);          // 2.000.000
        $this->assertFalse($st->isShrinkOver());                   // 0,50% = the tolerance, not over

        $partnerTrip = Trip::issue(['date' => '2026-09-10', 'truck_id' => $this->partnerTruck->id, 'driver_id' => $this->driver->id, 'route_id' => $this->route->id, 'customer_id' => $this->customer->id]);
        $this->assertSame(100000.0, $partnerTrip->wage); // no own rate: the route default
    }

    public function test_the_billed_weight_follows_the_contract_and_shrinkage_over_tolerance_is_flagged(): void
    {
        $this->world();
        Rate::create(['company_id' => $this->hl->id, 'customer_id' => $this->customer->id, 'valid_from' => '2026-10-01',
            'rate_ton_km' => 2500, 'weight_basis' => 'lowest', 'shrink_tolerance_pct' => 0.005]);

        $sept = $this->trip($this->own, '2026-09-30', dest: 19800, pit: 20000);
        $oct = $this->trip($this->own, '2026-10-01', dest: 20200, pit: 20000);

        $this->assertSame(2000.0, $sept->rate_ton_km);  // the contract in force on the day
        $this->assertTrue($sept->isShrinkOver());       // 1% > 0,5%
        $this->assertSame(20000.0, $oct->billed_kg);    // lowest of pit and destination
        $this->assertSame(50 * 2500 * 20.0, $oct->income);
        $this->assertSame(20000.0, Trip::billedKg('pit', 20000, 19000));
    }

    public function test_no_contract_on_the_date_refuses_the_surat_tugas(): void
    {
        $this->world();
        $this->expectException(ValidationException::class);
        Trip::issue(['date' => '2026-08-31', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id, 'route_id' => $this->route->id, 'customer_id' => $this->customer->id]);
    }
}
