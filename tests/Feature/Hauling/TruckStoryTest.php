<?php

namespace Tests\Feature\Hauling;

use App\Models\Company;
use App\Models\Hauling\Expense;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Trip;
use App\Models\Hauling\Truck;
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
        $this->partnerTruck->update(['leasing_per_month' => 3000000]); // a loss: explained by what cost it most
        $this->trip($this->own, '2026-09-02');
        $this->trip($this->own, '2026-09-03');
        $this->trip($this->own, '2026-09-03');
        $this->trip($this->partnerTruck, '2026-09-01');
        FuelClaim::create(['company_id' => $this->hl->id, 'number' => 'KS-1', 'date' => '2026-09-03', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id, 'port_liters' => 100, 'port_price' => 10000]);
        Expense::record(['truck_id' => $this->own->id, 'date' => '2026-09-03', 'kind' => 'toll', 'amount' => 50000], $this->hl->id);
        Expense::record(['truck_id' => $this->own->id, 'date' => '2026-09-06', 'kind' => 'workshop', 'amount' => 200000, 'note' => 'Bengkel luar'], $this->hl->id);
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
            foreach ($steps as $key => $step) { // the panel's records add up to the bar
                $this->assertEqualsWithDelta($step['amount'], collect($story['parts'][$key])->sum('amount'), 0.01, "{$truck->code} {$key}");
            }
        }
        $partner = TruckStory::explain($this->partnerTruck, $rows, $days[$this->partnerTruck->id], '2026-09-01', '2026-09-30');
        $this->assertSame(750000.0, $partner['estimate']);
        // one other truck ran: nothing to compare with. A long stay is the first cause and claims no rupiah; leasing is never compared
        $this->assertNull($partner['fleetProfit']);
        $this->assertSame([['16 hari di bengkel', null], ['Leasing Rp 3.000.000', -3000000.0], ['Bengkel belum ditagih ± Rp 750.000', -750000.0]],
            collect($partner['causes'])->map(fn ($c) => [$c['title'], $c['impact']])->all());

        // three other trucks that ran are a comparison, this one left out of it
        foreach (['T3', 'T4'] as $code) {
            $this->trip(Truck::create(['company_id' => $this->hl->id, 'code' => $code]), '2026-09-02');
        }
        $rows = TruckProfit::forPeriod($this->sep);
        $compared = TruckStory::explain($this->own, $rows, $days[$this->own->id], '2026-09-01', '2026-09-30');
        $this->assertNotNull($compared['fleetProfit']);
        $this->assertSame('3 rit', $compared['causes'][0]['title'], 'it ran more than the median');
        $this->assertSame(['T2', 'T3', 'T4'], collect($compared['peers'])->pluck('truck')->sort()->values()->all());
        $this->assertSame(1.0, $compared['medianTrips']);
        $this->assertNull(collect($compared['steps'])->firstWhere('key', 'leasing')['fleet']);

        // leasing over two open periods, capped at the sisa: still the sum of its rows
        $this->own->update(['leasing_left' => 1500000]);
        $both = TruckProfit::forRange($this->hl->id, '2026-09-01', '2026-10-31');
        $capped = TruckStory::explain($this->own->fresh(), $both, $days[$this->own->id], '2026-09-01', '2026-10-31');
        $this->assertSame([1000000.0, 500000.0], collect($capped['parts']['leasing'])->pluck('amount')->all());
        $this->assertSame(1500000.0, $both[$this->own->id]['leasing']);

        // the open job's bill lands when the truck goes out: only the scope holding today estimates it
        Carbon::setTestNow('2026-10-05 10:00');
        $estimate = fn (string $from, string $to) => TruckStory::explain($this->partnerTruck, TruckProfit::forRange($this->hl->id, $from, $to),
            TruckStory::days($this->hl->id, $from, $to, collect([$this->partnerTruck]))[$this->partnerTruck->id], $from, $to)['estimate'];
        $this->assertSame([0.0, 750000.0], [$estimate('2026-09-01', '2026-09-30'), $estimate('2026-10-01', '2026-10-31')]);
        $past = collect(TruckStory::events($this->partnerTruck, '2026-09-01', '2026-09-30'))->last();
        $this->assertSame(['2026-09-30', '26 hari sejak 5 Sep · belum keluar sampai hari ini'], [$past['date'], $past['note']], 'a past scope ends on its own last day');
        Carbon::setTestNow('2026-09-20 10:00');

        $events = collect(TruckStory::events($this->partnerTruck, '2026-09-01', '2026-09-30'));
        $this->assertSame(['trip', 'masuk', 'bengkel'], $events->pluck('kind')->all());
        $this->assertSame('16 hari sejak 5 Sep · perkiraan Rp 750.000 belum ditagih', $events->last()['note']);
        $this->assertSame('batal', collect(TruckStory::events($this->own, '2026-09-01', '2026-09-30'))->firstWhere('date', '2026-09-04')['kind']);
    }

    /** A scope's edges are business days: 07:00 WITA on the 1st is still the evening before in UTC. */
    public function test_a_job_that_left_early_on_the_first_morning_counts_that_day(): void
    {
        Carbon::setTestNow('2026-09-20 10:00');
        $this->world();
        URL::defaults(['company' => $this->hl->code]);
        $ws = Company::create(['code' => 'WS', 'name' => 'Bengkel', 'short' => 'Bengkel']);
        $vehicle = Vehicle::updateOrCreate(['company_id' => $ws->id, 'code' => 'T1'], ['type' => 'internal']);
        WorkOrder::withoutGlobalScopes()->create(['company_id' => $ws->id, 'number' => 'WO-1', 'vehicle_id' => $vehicle->id,
            'in_at' => BusinessTime::at('2026-08-30 14:00'), 'out_at' => BusinessTime::at('2026-09-01 07:00'), 'total' => 500000]);

        $days = TruckStory::days($this->hl->id, '2026-09-01', '2026-09-30', collect([$this->own]))[$this->own->id];
        $this->assertSame(['workshop', 'idle'], [$days[0]['status'], $days[1]['status']]);
        $this->assertSame('3 hari di bengkel · tagihan Rp 500.000', TruckStory::events($this->own, '2026-09-01', '2026-09-30')[0]['note']);
    }
}
