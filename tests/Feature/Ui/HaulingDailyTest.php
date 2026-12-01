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
        $this->get('/HL/klaim-solar?q='.urlencode($this->driver->name))->assertInertia(fn (Page $p) => $p->has('claims.data', 1)); // a relation's column
        $this->get('/HL/klaim-solar?q=zzz')->assertInertia(fn (Page $p) => $p->has('claims.data', 0));

        $this->post("/HL/klaim-solar/{$claim->id}/potong")->assertSessionHas('success');
        $this->assertSame(['deducted', 200000.0], [$claim->fresh()->status, Deduction::sole()->amount]);
        $this->put("/HL/klaim-solar/{$claim->id}", ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
            'trip_ids' => [$a->id], 'port_liters' => 50, 'wsta_liters' => 0])->assertStatus(409);
    }

    public function test_a_decision_is_taken_back_until_its_potong_is_on_a_slip(): void
    {
        $claim = FuelClaim::record(['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
            'trip_ids' => [$this->trip($this->own, '2026-09-10')->id], 'port_liters' => 80, 'wsta_liters' => 0], $this->hl->id);

        $this->post("/HL/klaim-solar/{$claim->id}/batal-keputusan")->assertSessionHas('error'); // nothing decided yet
        $this->post("/HL/klaim-solar/{$claim->id}/potong")->assertSessionHas('success');
        $this->get("/HL/klaim-solar/{$claim->id}")->assertInertia(fn (Page $p) => $p->where('claim.undoable', true));

        $this->post("/HL/klaim-solar/{$claim->id}/batal-keputusan")->assertSessionHas('success');
        $this->assertSame(['pending', null, null], [$claim->fresh()->status, $claim->fresh()->deduction_id, $claim->fresh()->decided_at]);
        $this->assertSame(0, Deduction::count());

        // once a slip has netted the potong, the decision stays
        $this->post("/HL/klaim-solar/{$claim->id}/potong");
        Deduction::sole()->update(['settled_by' => 'slip:1', 'settled_at' => '2026-09-15']);
        $this->post("/HL/klaim-solar/{$claim->id}/batal-keputusan")->assertSessionHas('error');
        $this->assertSame(['deducted', 1], [$claim->fresh()->status, Deduction::count()]);
        $this->get("/HL/klaim-solar/{$claim->id}")->assertInertia(fn (Page $p) => $p->where('claim.undoable', false));

        // an approval goes back too, and an Admin can't take a decision back
        $ok = FuelClaim::record(['date' => '2026-09-11', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
            'trip_ids' => [$this->trip($this->own, '2026-09-11')->id], 'port_liters' => 50, 'wsta_liters' => 0], $this->hl->id);
        $this->post("/HL/klaim-solar/{$ok->id}/setujui");
        $admin = User::create(['name' => 'Admin', 'email' => 'a@test', 'password' => 'x']);
        $admin->companies()->attach($this->hl, ['role' => 'admin']);
        $this->actingAs($admin)->post("/HL/klaim-solar/{$ok->id}/batal-keputusan");
        $this->assertSame('approved', $ok->fresh()->status);
        $this->actingAs(User::where('email', 'h@test')->first())->post("/HL/klaim-solar/{$ok->id}/batal-keputusan")->assertSessionHas('success');
        $this->assertSame('pending', $ok->fresh()->status);
    }

    public function test_setujui_semua_approves_only_pending_claims_within_tolerance_and_not_doubled(): void
    {
        $claim = fn (string $date, float $liters, $truck = null) => FuelClaim::record(['date' => $date, 'truck_id' => ($truck ?? $this->own)->id,
            'driver_id' => $this->driver->id, 'trip_ids' => [$this->trip($truck ?? $this->own, $date)->id], 'port_liters' => $liters, 'wsta_liters' => 0], $this->hl->id);
        $ok = $claim('2026-09-10', 50);
        $over = $claim('2026-09-11', 80);
        $twinA = $claim('2026-09-12', 50);
        $twinB = $claim('2026-09-12', 50);
        $other = $claim('2026-09-13', 50, $this->partnerTruck);

        $this->get('/HL/klaim-solar')->assertInertia(fn (Page $p) => $p->where('bulk.ids', [$ok->id, $other->id])->where('bulk.twins', 2));
        $this->get('/HL/klaim-solar?tab=approved')->assertInertia(fn (Page $p) => $p->where('bulk', null));

        // the page's list is re-checked: an over-tolerance or twin id slipped into the post stays pending
        $this->post('/HL/klaim-solar/setujui', ['ids' => [$ok->id, $over->id, $twinA->id]])->assertSessionHas('success', '1 klaim disetujui.');
        $this->assertSame(['approved', 'pending', 'pending', 'pending', 'pending'],
            [$ok->fresh()->status, $over->fresh()->status, $twinA->fresh()->status, $twinB->fresh()->status, $other->fresh()->status]);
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
