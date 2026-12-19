<?php

namespace Tests\Feature\Hauling;

use App\Models\Hauling\FuelClaim;
use App\Services\Hauling\Productivity;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Laporan Rute's fuel: a claim spread over its trips by their standard liters. */
class ProductivityTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    public function test_a_claim_is_spread_over_its_trips_without_rounding(): void
    {
        $this->world();
        $trips = collect(['2026-09-10', '2026-09-11', '2026-09-12'])->map(fn ($d) => $this->trip($this->own, $d)); // 3 × 50 L standard
        FuelClaim::record(['number' => 'KS-1', 'date' => '2026-09-12', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
            'port_liters' => 52, 'trip_ids' => $trips->pluck('id')->all()], $this->hl->id);

        $row = Productivity::byRoute($this->sep)->first();

        // 52 × 50 / 150 per trip: whole-number columns on sqlite once made it 17 × 3 = 51 (simulation, 2026-12-12)
        $this->assertEqualsWithDelta(52, $row['fuel_liters'], 0.001);
        $this->assertEqualsWithDelta((52 - 150) / 150, $row['fuel_variance'], 0.0001);
    }
}
