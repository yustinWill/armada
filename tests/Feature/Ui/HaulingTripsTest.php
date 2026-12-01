<?php

namespace Tests\Feature\Ui;

use App\Models\Attachment;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Place;
use App\Models\Hauling\Trip;
use App\Models\User;
use App\Services\Hauling\FuelBalance;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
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
            ->where('company.code', 'HL')->has('nav', 5)->where('kpis.openTrips', 0)
            ->where('fetchedAt', fn ($at) => str_ends_with($at, 'Z'))->where('businessZone', 'WITA'));
        $this->get('/KT')->assertNotFound();
    }

    public function test_the_customer_list_holds_only_customers_with_a_hauling_tarif(): void
    {
        Contact::create(['code' => 'CS-BKL', 'name' => 'Pelanggan Bengkel', 'is_customer' => true]); // shared, no Hauling tarif
        $this->actingAs($this->admin)->get('/HL/surat-tugas')->assertInertia(fn (Page $page) => $page
            ->where('options.customers', fn ($c) => collect($c)->pluck('value')->all() === [$this->customer->id]));
    }

    public function test_an_open_surat_tugas_is_edited_and_a_wrong_photo_removed(): void
    {
        Storage::fake('local');
        $this->actingAs($this->admin);
        $form = ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id, 'route_id' => $this->route->id, 'customer_id' => $this->customer->id];
        $this->post('/HL/surat-tugas', $form + ['files' => [UploadedFile::fake()->image('salah.jpg')]])->assertSessionHas('success');
        $trip = Trip::sole();

        $other = Contact::create(['code' => 'D-09', 'name' => 'Sopir Dua', 'is_driver' => true]);
        $this->put("/HL/surat-tugas/{$trip->id}", ['driver_id' => $other->id, 'date' => '2026-09-11'] + $form)->assertSessionHas('success');
        $this->assertSame([$other->id, '2026-09-11'], [$trip->fresh()->driver_id, $trip->fresh()->date->toDateString()]);

        $file = Attachment::sole();
        $this->delete("/HL/lampiran/{$file->id}")->assertSessionHas('success', 'Lampiran salah.jpg dihapus.');
        $this->assertModelMissing($file);
        Storage::disk('local')->assertMissing($file->path);

        $this->post("/HL/surat-tugas/{$trip->id}/timbangan", ['pit_kg' => 20100, 'destination_kg' => 20000])->assertSessionHas('success');
        $this->put("/HL/surat-tugas/{$trip->id}", $form)->assertStatus(409); // after Tiba it is corrected through Tiba, not edited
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

        $this->post("/HL/surat-tugas/{$trip->id}/timbangan", ['pit_kg' => 20100, 'destination_kg' => 20000])->assertSessionHas('success');
        $this->assertSame(2000000.0, $trip->fresh()->income);
        $clerk = User::create(['name' => 'Admin', 'email' => 'a@test', 'password' => 'x']);
        $clerk->companies()->attach($this->hl, ['role' => 'admin']);
        $this->actingAs($clerk)->post("/HL/surat-tugas/{$trip->id}/timbangan", ['destination_kg' => 1])->assertStatus(409); // an admin can't redo Tiba
        $this->actingAs($this->admin);

        $this->post('/HL/surat-tugas', $form)->assertSessionHas('success');
        $open = Trip::where('status', 'open')->sole();
        $this->post("/HL/surat-tugas/{$open->id}/batal")->assertSessionHas('success');
        $this->assertSame('cancelled', $open->fresh()->status);

        $this->get("/HL/surat-tugas/{$trip->id}/cetak")->assertInertia(fn (Page $page) => $page->component('hauling/trips/print')->where('trip.number', $trip->number));
    }

    public function test_the_driver_pages_day_link_finds_the_trips_by_driver_code(): void
    {
        $this->actingAs($this->admin);
        $this->post('/HL/surat-tugas', ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id, 'route_id' => $this->route->id, 'customer_id' => $this->customer->id]);

        // drivers/show links a calendar day to the trip list searched by the driver's code
        $this->get('/HL/surat-tugas?tab=all&q='.urlencode($this->driver->code))
            ->assertInertia(fn (Page $page) => $page->has('trips.data', 1)->where('trips.data.0.driverId', $this->driver->id));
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
            'route_id' => $this->route->id, 'customer_id' => $this->customer->id])->assertNotFound(); // hauling pages exist only under HL

        $this->get("/XX/surat-tugas/{$trip->id}/cetak")->assertNotFound(); // HL's trip under another company's URL
    }

    /**
     * Berangkat then Tiba (user, 2026-11-03): the pit admin issues with the pit netto and a photo, the port admin records
     * the destination netto, the port fuel and the receipt; a claim on that trip takes its port litres and price from Tiba,
     * and the tank estimate counts the port fill on the trip's own day, once.
     */
    public function test_berangkat_then_tiba_with_photos_and_the_port_fuel_feeds_the_claim(): void
    {
        Storage::fake('local');
        $clerk = User::create(['name' => 'Admin Pit', 'email' => 'pit@test', 'password' => 'x']);
        $clerk->companies()->attach($this->hl, ['role' => 'admin']);
        $this->actingAs($clerk)->post('/HL/surat-tugas', ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
            'route_id' => $this->route->id, 'customer_id' => $this->customer->id, 'pit_kg' => 20100, 'files' => [UploadedFile::fake()->image('tiket-pit.jpg')]])->assertSessionHas('success');
        $trip = Trip::sole();
        $this->assertSame([20100.0, 'open', $clerk->id], [$trip->pit_kg, $trip->status, $trip->departed_by]);

        $port = User::create(['name' => 'Admin Pelabuhan', 'email' => 'port@test', 'password' => 'x']);
        $port->companies()->attach($this->hl, ['role' => 'admin']);
        $this->actingAs($port)->post("/HL/surat-tugas/{$trip->id}/timbangan", ['destination_kg' => 20000, 'port_liters' => 50, 'port_fuel_amount' => 340000,
            'files' => [UploadedFile::fake()->create('nota.pdf', 200, 'application/pdf')]])->assertSessionHas('success');
        $trip->refresh();
        $this->assertSame(['done', 20100.0, 50.0, $port->id], [$trip->status, $trip->pit_kg, $trip->port_liters, $trip->arrived_by]);

        $this->get("/HL/surat-tugas/{$trip->id}")->assertInertia(fn (Page $p) => $p->component('hauling/trips/show')
            ->where('trip.departed.by', 'Admin Pit')->where('trip.arrived.by', 'Admin Pelabuhan')
            ->where('trip.departed.files.0.name', 'tiket-pit.jpg')->where('trip.arrived.files.0.name', 'nota.pdf'));
        $file = Attachment::where('side', 'tiba')->sole();
        Storage::disk('local')->assertExists($file->path);
        $this->get("/HL/lampiran/{$file->id}")->assertOk();

        // the claim ignores the port litres typed on the form: they come from Tiba, at the receipt's price
        $this->actingAs($this->admin)->post('/HL/klaim-solar', ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
            'trip_ids' => [$trip->id], 'port_liters' => 999, 'wsta_liters' => 20])->assertSessionHas('success');
        $claim = FuelClaim::sole();
        $this->assertSame([50.0, 6800.0], [$claim->port_liters, $claim->port_price]);

        $events = FuelBalance::events($this->own);
        $this->assertSame([['fill', 20.0], ['trip', -$trip->standard_liters], ['arrival', 50.0]], $events->map(fn ($e) => [$e['kind'], $e['liters']])->all(),
            'the claim adds only its WSTA litres; the port fill counts once, after its trip');

        // the Dasbor's Aktivitas terbaru says who did each step
        $did = fn ($feed, string $kind, string $who) => collect($feed)->contains(fn ($a) => $a['kind'] === $kind && $a['who'] === $who);
        $this->get('/HL')->assertInertia(fn (Page $p) => $p->where('activity', fn ($feed) => $did($feed, 'berangkat', 'Admin Pit') && $did($feed, 'tiba', 'Admin Pelabuhan')));
    }

    /** Aktivitas (user, 2026-11-16): edits, deletes and the lock show beside the events, paged by time, one kind at a time. */
    public function test_aktivitas_shows_edits_deletes_and_the_lock_and_pages_older(): void
    {
        $this->actingAs($this->admin)->post('/HL/surat-tugas', ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
            'route_id' => $this->route->id, 'customer_id' => $this->customer->id, 'pit_kg' => 20100])->assertSessionHas('success');
        $trip = Trip::sole();
        $this->travel(1)->minutes();
        $this->post("/HL/surat-tugas/{$trip->id}/timbangan", ['destination_kg' => 20000])->assertSessionHas('success'); // Tiba: its own row, not an edit
        $this->travel(1)->minutes();
        $trip->refresh()->update(['destination_kg' => 19800]); // a fix after the fact
        $this->travel(1)->minutes();
        Place::create(['company_id' => $this->hl->id, 'code' => 'PX', 'name' => 'Pit X', 'kind' => 'pit'])->delete();
        $this->travel(1)->minutes();
        $this->hl->update(['locked_until' => '2026-09-30']);

        $feed = fn (string $url) => $this->get($url)->assertOk()->viewData('page')['props']['items'];
        $all = $feed('/HL/aktivitas');
        $this->assertSame(['kunci', 'hapus', 'ubah', 'tiba', 'berangkat'], array_column($all, 'kind'));
        $this->assertSame(['Tanggal penguncian', 'dikunci sampai 30 Sep 2026', 'Admin Hauling'], [$all[0]['doc'], $all[0]['detail'], $all[0]['who']]);
        $this->assertSame(['PX', 'Pit & pelabuhan dihapus', null], [$all[1]['doc'], $all[1]['detail'], $all[1]['href']]);
        $this->assertStringContainsString('Surat tugas · Netto tujuan (kg): 20.000 → 19.800', $all[2]['detail']);

        $this->assertSame(['ubah', 'tiba', 'berangkat'], array_column($feed('/HL/aktivitas?sebelum='.urlencode($all[1]['at'])), 'kind'));
        $this->assertSame(['ubah'], array_column($feed('/HL/aktivitas?jenis=ubah'), 'kind'));
        $this->get('/HL')->assertInertia(fn (Page $p) => $p->where('activity.0.kind', 'kunci'));
    }
}
