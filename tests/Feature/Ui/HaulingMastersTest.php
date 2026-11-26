<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Place;
use App\Models\Hauling\Rate;
use App\Models\Hauling\Route as HaulingRoute;
use App\Models\Hauling\Setting;
use App\Models\Hauling\Truck;
use App\Models\User;
use App\Models\Workshop\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Page;
use Tests\Feature\Hauling\HaulingFixture;
use Tests\TestCase;

/** Hauling reports and masters on the new pages. */
class HaulingMastersTest extends TestCase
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

    public function test_a_new_truck_is_a_bengkel_vehicle_and_follows_its_partner(): void
    {
        $ws = Company::create(['code' => Company::WORKSHOP, 'name' => 'Bengkel', 'short' => 'Bengkel']);
        Vehicle::create(['company_id' => $ws->id, 'code' => 'T8', 'type' => 'external', 'contact_id' => $this->customer->id]);
        $truck = fn (string $code, array $more = []) => $this->post('/HL/truk', ['code' => $code, 'leasing_per_month' => 0, 'leasing_left' => 0, 'dp_per_month' => 0, 'dp_left' => 0, 'active' => true] + $more)->assertSessionHas('success');

        $truck('T9', ['partner_id' => $this->partner->id]);
        $truck('T8'); // Bengkel already has T8 as an outside vehicle: left as it is
        $vehicles = fn () => Vehicle::withoutGlobalScopes()->where('company_id', $ws->id)->orderBy('code')->get(['code', 'type', 'contact_id'])->toArray();
        $this->assertSame([
            ['code' => 'T8', 'type' => 'external', 'contact_id' => $this->customer->id],
            ['code' => 'T9', 'type' => 'internal', 'contact_id' => $this->partner->id],
        ], $vehicles());

        Truck::where('code', 'T9')->sole()->update(['partner_id' => null]); // bought from the partner
        $this->assertNull(Vehicle::withoutGlobalScopes()->where('code', 'T9')->sole()->contact_id);

        // trucks from before the hook get theirs from the migration
        Vehicle::withoutGlobalScopes()->where('code', 'T9')->delete();
        (require database_path('migrations/2026_11_08_000001_workshop_add_missing_fleet_vehicles.php'))->up();
        $this->assertSame(['T1', 'T2', 'T8', 'T9'], array_column($vehicles(), 'code'));
    }

    public function test_reports_and_their_csv(): void
    {
        $this->trip($this->own, '2026-09-10');
        // Laba per Truk is Kinerja Truk's Laba tab now (user, 2026-11-26); the old address leads there
        $this->get("/HL/laporan/laba-truk?period={$this->sep->id}")->assertRedirect("/HL/status-truk?tampil=laba&period={$this->sep->id}");
        $this->get("/HL/status-truk?tampil=laba&period={$this->sep->id}")->assertInertia(fn (Page $p) => $p->component('hauling/trucks/status')
            ->has('profit.rows', 2)->where('profit.rows.0.truck', 'T1')->where('profit.rows.0.income', 2000000)
            ->has('profit.rows.0.routes', 1)->where('profit.rows.0.routes.0.trips', 1)->where('profit.rows.0.routes.0.income', 2000000) // the truck's routes, as Lark's Report Houling
            ->where('profit.rows.1.truck', 'T2')->where('profit.rows.1.trips', 0)); // the partner's truck didn't run: still a row, for its leasing
        $this->get("/HL/laporan/sopir?period={$this->sep->id}")->assertInertia(fn (Page $p) => $p->has('rows', 1));
        $this->get("/HL/laporan/rute?period={$this->sep->id}")->assertInertia(fn (Page $p) => $p->has('rows', 1));
        $csv = $this->get("/HL/laporan/laba-truk/csv?period={$this->sep->id}")->assertOk()->streamedContent();
        $this->assertStringContainsString('Truk;Kepemilikan;Ritase', $csv);
        $this->get('/HL/laporan/tidak-ada')->assertNotFound();
    }

    public function test_masters_save(): void
    {
        $this->post('/HL/truk', ['code' => 'T9', 'leasing_per_month' => 0, 'leasing_left' => 0, 'dp_per_month' => 0, 'dp_left' => 0, 'active' => true])->assertSessionHas('success');
        $this->post('/HL/truk', ['code' => 'T9', 'leasing_per_month' => 0, 'leasing_left' => 0, 'dp_per_month' => 0, 'dp_left' => 0])->assertSessionHasErrors('code');
        $t9 = Truck::where('code', 'T9')->sole();

        $route = ['code' => 'R1', 'origin_id' => $this->route->origin_id, 'destination_id' => $this->route->destination_id, 'km' => 60, 'standard_liters' => 70, 'default_wage' => 120000,
            'wages' => [['truck_id' => $t9->id, 'amount' => 175000]]];
        $this->put("/HL/rute/{$this->route->id}", $route)->assertSessionHas('success');
        $this->assertSame([60.0, 175000.0], [$this->route->fresh()->km, $this->route->fresh()->wageFor($t9)]);
        $this->assertSame(120000.0, $this->route->fresh()->wageFor($this->own), 'the old per-truck wage was replaced by the list');

        $this->post('/HL/rute', ['code' => 'R2'] + $route)->assertSessionHas('success');
        $this->assertSame(175000.0, HaulingRoute::where('code', 'R2')->sole()->wageFor($t9));

        $truck = ['code' => 'T9', 'plate' => 'KT 8001 AB', 'leasing_per_month' => 0, 'leasing_left' => 0, 'dp_per_month' => 0, 'dp_left' => 0, 'active' => false];
        $this->put("/HL/truk/{$t9->id}", $truck)->assertSessionHas('success');
        $this->assertSame(['KT 8001 AB', false], [$t9->fresh()->plate, (bool) $t9->fresh()->active]);
        $this->put("/HL/truk/{$t9->id}", ['code' => $this->own->code] + $truck)->assertSessionHasErrors('code');

        $this->post('/HL/pit-pelabuhan', ['code' => 'PIT-2', 'name' => 'Pit Dua', 'kind' => 'pit'])->assertSessionHas('success');
        $pit = Place::where('code', 'PIT-2')->sole();
        $this->put("/HL/pit-pelabuhan/{$pit->id}", ['code' => 'PIT-2', 'name' => 'Pit Dua Baru', 'kind' => 'pit'])->assertSessionHas('success');
        $this->assertSame('Pit Dua Baru', $pit->fresh()->name);
        $this->put("/HL/pit-pelabuhan/{$pit->id}", ['code' => Place::whereKeyNot($pit->id)->value('code'), 'name' => 'x', 'kind' => 'pit'])->assertSessionHasErrors('code');

        $this->post('/HL/tarif', ['customer_id' => $this->customer->id, 'valid_from' => '2026-11-01', 'rate_ton_km' => 2100, 'weight_basis' => 'pit', 'shrink_tolerance_pct' => 0.5])->assertSessionHas('success');
        $this->assertSame(0.005, Rate::where('valid_from', '2026-11-01')->sole()->shrink_tolerance_pct);

        // a tarif edit reaches only trips issued after it: each trip keeps the tarif it was issued with
        $trip = $this->trip($this->own, '2026-09-10');
        $rate = Rate::where('valid_from', '<=', '2026-09-10')->orderByDesc('valid_from')->first();
        $this->put("/HL/tarif/{$rate->id}", ['customer_id' => $this->customer->id, 'valid_from' => $rate->valid_from->toDateString(), 'rate_ton_km' => 9999, 'weight_basis' => 'pit', 'shrink_tolerance_pct' => 0])->assertSessionHas('success');
        $this->assertSame([9999.0, $trip->rate_ton_km], [$rate->fresh()->rate_ton_km, $trip->fresh()->rate_ton_km]);

        $this->put('/HL/pengaturan-hauling', ['advance_pct' => 25, 'fuel_tolerance_pct' => 15, 'fuel_tolerance_liters' => 8, 'fuel_price_port' => 11000, 'fuel_price_wsta' => 12500])->assertSessionHas('success');
        $this->assertSame([0.25, 0.15, 8.0], [Setting::for($this->hl->id)->advance_pct, Setting::for($this->hl->id)->fuel_tolerance_pct, Setting::for($this->hl->id)->fuel_tolerance_liters]);
        // who changed what, shown under the form
        $this->get('/HL/pengaturan-hauling')->assertInertia(fn (Page $p) => $p->where('settings.advance_pct', 25)->where('settings.fuel_tolerance_liters', 8)
            ->where('history.0.by', 'Admin')->where('history.0.changes', fn ($c) => collect($c)->contains('Toleransi solar: 10% → 15%') && collect($c)->contains('Toleransi solar per ritase: 0 L → 8 L') && collect($c)->contains('Harga solar pelabuhan: Rp 10.000 → Rp 11.000')));
    }

    public function test_a_place_and_a_route_have_their_own_pages(): void
    {
        $t = $this->trip($this->own, '2026-09-10');
        $this->get("/HL/pit-pelabuhan/{$this->route->origin_id}")->assertOk()->assertInertia(fn (Page $p) => $p->component('hauling/masters/place')
            ->where('place.kind', 'pit')->has('routes', 1)->where('routes.0.id', $this->route->id)->where('routes.0.other.id', $this->route->destination_id)->where('routes.0.trips', 1));
        $this->get("/HL/pit-pelabuhan/{$this->route->destination_id}")->assertInertia(fn (Page $p) => $p->where('place.kind', 'port')->where('routes.0.other.id', $this->route->origin_id));

        $this->put("/HL/rute/{$this->route->id}", ['code' => $this->route->code, 'origin_id' => $this->route->origin_id, 'destination_id' => $this->route->destination_id, 'km' => 61, 'standard_liters' => $this->route->standard_liters, 'default_wage' => $this->route->default_wage])->assertSessionHas('success');
        $this->get("/HL/rute/{$this->route->id}")->assertOk()->assertInertia(fn (Page $p) => $p->component('hauling/masters/route')
            ->where('byTruck.0.id', $this->own->id)->where('byTruck.0.trips', 1)->where('trips.0.id', $t->id)
            ->where('history.0.changes', fn ($c) => collect($c)->contains(fn ($line) => str_starts_with($line, 'Jarak: ') && str_ends_with($line, '→ 61 km'))));
    }

    public function test_a_customer_page_holds_its_tarif_invoices_trips_and_history(): void
    {
        $t = $this->trip($this->own, '2026-09-10');
        $this->get('/HL/pelanggan')->assertOk()->assertInertia(fn (Page $p) => $p->component('hauling/customers/index')
            ->where('customers', fn ($c) => collect($c)->pluck('id')->contains($this->customer->id)));
        $rate = Rate::where('customer_id', $this->customer->id)->orderByDesc('valid_from')->first();
        $this->put("/HL/tarif/{$rate->id}", ['customer_id' => $this->customer->id, 'valid_from' => $rate->valid_from->toDateString(), 'rate_ton_km' => 2222, 'weight_basis' => $rate->weight_basis, 'shrink_tolerance_pct' => 0.5])
            ->assertSessionHas('success');
        $this->get("/HL/pelanggan/{$this->customer->id}")->assertOk()->assertInertia(fn (Page $p) => $p->component('hauling/customers/show')
            ->where('customer.id', $this->customer->id)->where('trips.0.id', $t->id)
            ->where('rates', fn ($r) => collect($r)->contains('rate_ton_km', 2222))
            ->where('history.0.changes', fn ($c) => collect($c)->contains(fn ($l) => str_starts_with($l, 'Tarif per ton-km: ') && str_ends_with($l, '→ Rp 2.222'))));
    }

    public function test_a_driver_page_shows_the_trips_and_days_behind_productivity(): void
    {
        $this->trip($this->own, '2026-09-20');
        $this->trip($this->own, '2026-09-20');
        $this->trip($this->own, '2026-09-22');
        $days = $this->sep->starts_on->diffInDays($this->sep->ends_on) + 1;
        $this->get("/HL/sopir/{$this->driver->id}?period={$this->sep->id}")->assertOk()->assertInertia(fn (Page $p) => $p->component('hauling/drivers/show')
            ->where('driver.id', $this->driver->id)->has('trips', 3)->has('days', (int) $days)
            ->where('days', fn ($d) => collect($d)->where('trips', '>', 0)->count() === 2 && collect($d)->firstWhere('date', '2026-09-20')['trips'] === 2));
    }

    public function test_calibration_from_the_routes_page(): void
    {
        $t = $this->trip($this->own, '2026-09-10');
        FuelClaim::record(['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id, 'trip_ids' => [$t->id], 'port_liters' => 62, 'wsta_liters' => 0], $this->hl->id);
        $before = $this->route->standard_liters;
        // the preview shows what would change and saves nothing
        $this->getJson('/HL/rute/kalibrasi/pratinjau?from=2026-09-01&to=2026-09-30')->assertOk()
            ->assertJsonPath('0.code', $this->route->code)->assertJsonPath('0.new', 62)->assertJsonPath('0.trips', 1);
        $this->getJson('/HL/rute/kalibrasi/pratinjau')->assertOk()->assertExactJson([]);
        $this->assertSame($before, $this->route->fresh()->standard_liters);
        // only the routes left ticked change
        $this->post('/HL/rute/kalibrasi', ['from' => '2026-09-01', 'to' => '2026-09-30', 'routes' => ['ANOTHER']])->assertSessionHas('error');
        $this->assertSame($before, $this->route->fresh()->standard_liters);
        $this->post('/HL/rute/kalibrasi', ['from' => '2026-09-01', 'to' => '2026-09-30', 'routes' => [$this->route->code]])->assertSessionHas('success');
        $this->assertSame(62.0, $this->route->fresh()->standard_liters);
    }

    public function test_a_fuel_claim_is_numbered_kl_not_the_kantin_sales_ks(): void
    {
        $t = $this->trip($this->own, '2026-09-10');
        $claim = FuelClaim::record(['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id, 'trip_ids' => [$t->id], 'port_liters' => 62, 'wsta_liters' => 0], $this->hl->id);
        $this->assertStringStartsWith('KL-2609-', $claim->number); // KS- is a kantin sale; both show on a driver's slip
    }
}
