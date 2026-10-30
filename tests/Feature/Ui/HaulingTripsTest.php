<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Hauling\Trip;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Page;
use Tests\Feature\Hauling\HaulingFixture;
use Tests\TestCase;

/** The new (Inertia) Surat Tugas pages: access, scoping and every action of the admin's day. */
class HaulingTripsTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->world();
        $this->admin = User::create(['name' => 'Admin Hauling', 'email' => 'h@test', 'password' => 'secret']);
        $this->admin->companies()->attach($this->hl, ['role' => 'kepala']);
    }

    public function test_login_lands_on_the_users_company_and_other_companies_are_404(): void
    {
        Company::create(['code' => 'KT', 'name' => 'Kantin', 'short' => 'Kantin']);
        $this->get('/HL')->assertRedirect('/masuk');
        $this->post('/masuk', ['email' => 'h@test', 'password' => 'wrong'])->assertSessionHasErrors('email');
        $this->post('/masuk', ['email' => 'h@test', 'password' => 'secret'])->assertRedirect('/HL'); // back to where they were going
        $this->get('/')->assertRedirect('/HL');
        $this->get('/HL')->assertOk()->assertInertia(fn (Page $page) => $page->component('hauling/dashboard')
            ->where('company.code', 'HL')->has('nav', 5)->where('kpis.openTrips', 0));
        $this->get('/KT')->assertNotFound();
        $this->get('/app/HL')->assertOk(); // the old Filament pages keep working during the move
    }

    public function test_issue_weigh_and_cancel_through_the_new_page(): void
    {
        $this->actingAs($this->admin);
        $form = ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id, 'route_id' => $this->route->id, 'customer_id' => $this->customer->id];

        $this->post('/HL/surat-tugas', $form)->assertRedirect()->assertSessionHas('success');
        $trip = Trip::sole();
        $this->assertSame([30000.0, 'open'], [$trip->advance, $trip->status]);

        $this->get('/HL/surat-tugas')->assertInertia(fn (Page $page) => $page->component('hauling/trips/index')
            ->has('trips.data', 1)->where('trips.data.0.number', $trip->number)->where('counts.open', 1)
            ->has('options.trucks', 2)->where('options.advancePct', 0.2));

        $this->put("/HL/surat-tugas/{$trip->id}/timbangan", ['pit_kg' => 20100, 'destination_kg' => 20000])->assertSessionHas('success');
        $this->assertSame(2000000.0, $trip->fresh()->income);
        $this->put("/HL/surat-tugas/{$trip->id}/timbangan", ['pit_kg' => 1, 'destination_kg' => 1])->assertStatus(409);

        $this->post('/HL/surat-tugas', $form)->assertSessionHas('success');
        $open = Trip::where('status', 'open')->sole();
        $this->post("/HL/surat-tugas/{$open->id}/batal")->assertSessionHas('success');
        $this->assertSame('cancelled', $open->fresh()->status);

        $this->get("/HL/surat-tugas/{$trip->id}/cetak")->assertInertia(fn (Page $page) => $page->component('hauling/trips/print')->where('trip.number', $trip->number));
    }

    public function test_validation_and_another_companys_records_are_refused(): void
    {
        // issued first: a request leaves its company bound in the test's app, which would scope this lookup
        $trip = Trip::issue(['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id, 'route_id' => $this->route->id, 'customer_id' => $this->customer->id]);
        $other = Company::create(['code' => 'XX', 'name' => 'Lain', 'short' => 'Lain']);
        $this->admin->companies()->attach($other, ['role' => 'kepala']);
        $this->actingAs($this->admin);
        $this->post('/HL/surat-tugas', ['date' => '2026-09-10'])->assertSessionHasErrors(['truck_id', 'driver_id', 'route_id', 'customer_id']);

        $this->post('/XX/surat-tugas', ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
            'route_id' => $this->route->id, 'customer_id' => $this->customer->id])->assertSessionHasErrors(['truck_id', 'route_id']);

        $this->get("/XX/surat-tugas/{$trip->id}/cetak")->assertNotFound(); // HL's trip under another company's URL
    }
}
