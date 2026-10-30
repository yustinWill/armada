<?php

namespace Tests\Feature\Ui;

use App\Models\Deduction;
use App\Models\Hauling\Expense;
use App\Models\Hauling\FuelClaim;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Page;
use Tests\Feature\Hauling\HaulingFixture;
use Tests\TestCase;

/** Klaim Solar and Biaya Lain on the new pages. */
class HaulingDailyTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->world();
        $user = User::create(['name' => 'Admin', 'email' => 'h@test', 'password' => 'x']);
        $user->companies()->attach($this->hl, ['role' => 'kepala']);
        $this->actingAs($user);
    }

    public function test_a_claim_links_its_trips_and_the_excess_is_deducted(): void
    {
        $a = $this->trip($this->own, '2026-09-10');
        $b = $this->trip($this->own, '2026-09-10');
        $this->getJson("/HL/klaim-solar/ritase?truck_id={$this->own->id}")->assertJsonCount(2);

        $this->post('/HL/klaim-solar', ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
            'trip_ids' => [$a->id, $b->id], 'port_liters' => 130, 'wsta_liters' => 0])->assertSessionHas('success');
        $claim = FuelClaim::sole();
        $this->assertSame([100.0, 1300000.0, 'pending'], [$claim->standard_liters, $claim->amount, $claim->status]);
        $this->getJson("/HL/klaim-solar/ritase?truck_id={$this->own->id}")->assertJsonCount(0); // both claimed now
        $this->getJson("/HL/klaim-solar/ritase?truck_id={$this->own->id}&claim_id={$claim->id}")->assertJsonCount(2)->assertJsonPath('0.onClaim', true);

        $this->get('/HL/klaim-solar')->assertInertia(fn (Page $p) => $p->component('hauling/fuel-claims/index')
            ->where('claims.data.0.over', true)->where('claims.data.0.excess', 200000)->where('counts.pending', 1));

        $this->post("/HL/klaim-solar/{$claim->id}/potong")->assertSessionHas('success');
        $this->assertSame(['deducted', 200000.0], [$claim->fresh()->status, Deduction::sole()->amount]);
        $this->put("/HL/klaim-solar/{$claim->id}", ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
            'trip_ids' => [$a->id], 'port_liters' => 50, 'wsta_liters' => 0])->assertStatus(409);
    }

    public function test_a_trip_of_another_truck_or_already_claimed_is_refused(): void
    {
        $other = $this->trip($this->partnerTruck, '2026-09-10');
        $this->post('/HL/klaim-solar', ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
            'trip_ids' => [$other->id], 'port_liters' => 50, 'wsta_liters' => 0])->assertSessionHasErrors('trip_ids.0');
    }

    public function test_expenses_and_workshop_bills_are_read_only(): void
    {
        $this->post('/HL/biaya', ['date' => '2026-09-15', 'truck_id' => $this->own->id, 'kind' => 'toll', 'amount' => 85000])->assertSessionHas('success');
        $e = Expense::sole();
        $this->put("/HL/biaya/{$e->id}", ['date' => '2026-09-15', 'truck_id' => $this->own->id, 'kind' => 'fine', 'amount' => 250000])->assertSessionHas('success');
        $this->assertSame(['fine', 250000.0], [$e->fresh()->kind, $e->fresh()->amount]);
        $this->post('/HL/biaya', ['date' => '2026-09-15', 'truck_id' => $this->own->id, 'kind' => 'workshop', 'amount' => 1])->assertSessionHasErrors('kind');

        $this->get('/HL/biaya?kind=fine')->assertInertia(fn (Page $p) => $p->component('hauling/expenses/index')->where('total', 250000)->has('expenses.data', 1));
        $this->delete("/HL/biaya/{$e->id}")->assertSessionHas('success');
        $this->assertSame(0, Expense::count());
    }
}
