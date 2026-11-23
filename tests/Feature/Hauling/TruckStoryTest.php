<?php

namespace Tests\Feature\Hauling;

use App\Models\Company;
use App\Models\Hauling\Trip;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use App\Services\Hauling\TruckProfit;
use App\Services\Hauling\TruckStory;
use App\Support\BusinessTime;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

/** The truck page's story (user, 2026-11-24): it ties to Laba per Truk, and adds only the open job's estimate. */
class TruckStoryTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    public function test_the_story_ties_to_laba_per_truk_and_tells_the_days_and_the_open_job(): void
    {
        Carbon::setTestNow('2026-09-20 10:00');
        $this->world();
        URL::defaults(['company' => $this->hl->code]); // the story links its trips and claims, as a request would
        $this->partnerTruck->update(['leasing_per_period' => 3000000]); // a loss: explained by what cost it most
        $this->trip($this->own, '2026-09-02');
        $this->trip($this->own, '2026-09-03');
        $this->trip($this->own, '2026-09-03');
        $this->trip($this->partnerTruck, '2026-09-01');
        Trip::issue(['date' => '2026-09-04', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id, 'route_id' => $this->route->id, 'customer_id' => $this->customer->id])
            ->update(['status' => 'cancelled']);
        $ws = Company::create(['code' => 'WS', 'name' => 'Bengkel', 'short' => 'Bengkel']);
        $vehicle = Vehicle::updateOrCreate(['company_id' => $ws->id, 'code' => 'T2'], ['type' => 'internal']);
        WorkOrder::withoutGlobalScopes()->create(['company_id' => $ws->id, 'number' => 'WO-1', 'vehicle_id' => $vehicle->id,
            'in_at' => BusinessTime::at('2026-09-05 14:00'), 'complaint' => 'Rem blong', 'total' => 750000]);
        $rows = TruckProfit::forPeriod($this->sep);
        $days = TruckStory::days($this->hl->id, '2026-09-01', '2026-09-30', collect([$this->own, $this->partnerTruck]));

        $status = fn ($truck, $date) => collect($days[$truck->id])->firstWhere('date', $date);
        $this->assertSame(['trip', 2], [$status($this->own, '2026-09-03')['status'], $status($this->own, '2026-09-03')['trips']]);
        $this->assertSame('idle', $status($this->own, '2026-09-04')['status'], 'a cancelled trip is no work');
        $this->assertSame(['workshop', 'WO-1'], [$status($this->partnerTruck, '2026-09-12')['status'], $status($this->partnerTruck, '2026-09-12')['job']]);
        $this->assertSame('future', $status($this->partnerTruck, '2026-09-25')['status']);
        $this->assertCount(30, $days[$this->own->id]);

        // the waterfall ends on Laba per Truk's profit; the open job is its own step, kept out of the profit
        foreach ([$this->own, $this->partnerTruck] as $truck) {
            $story = TruckStory::explain($truck, $rows, $days[$truck->id], '2026-09-01', '2026-09-30');
            $steps = collect($story['steps'])->keyBy('key');
            $this->assertEqualsWithDelta($rows[$truck->id]['profit'], $steps['income']['amount'] - $steps->except(['income', 'estimate'])->sum('amount'), 0.01);
            $this->assertSame($rows[$truck->id]['profit'], $story['profit']);
        }
        $partner = TruckStory::explain($this->partnerTruck, $rows, $days[$this->partnerTruck->id], '2026-09-01', '2026-09-30');
        $this->assertSame(750000.0, $partner['estimate']);
        $this->assertStringContainsString('Bengkel belum ditagih', collect($partner['causes'])->pluck('title')->join('|'));
        $this->assertStringContainsString('16 hari di bengkel', $partner['causes'][0]['note'] ?? '', 'the lost rit names the days in the workshop');

        $events = collect(TruckStory::events($this->partnerTruck, '2026-09-01', '2026-09-30'));
        $this->assertSame(['trip', 'masuk', 'bengkel'], $events->pluck('kind')->all());
        $this->assertSame('16 hari sejak 5 Sep · perkiraan Rp 750.000 belum ditagih', $events->last()['note']);
        $this->assertSame('batal', collect(TruckStory::events($this->own, '2026-09-01', '2026-09-30'))->firstWhere('date', '2026-09-04')['kind']);
    }
}
