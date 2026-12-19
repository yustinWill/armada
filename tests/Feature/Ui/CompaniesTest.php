<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Hauling\Truck;
use App\Models\User;
use App\Models\Workshop\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Perusahaan: the owner adds a second company of a kind. */
class CompaniesTest extends TestCase
{
    use RefreshDatabase;

    private function owner(): User
    {
        $hl = Company::create(['code' => 'HL', 'name' => 'Hauling', 'short' => 'HL']);
        Company::create(['code' => 'WS', 'name' => 'Bengkel', 'short' => 'WS']);
        foreach ([['2026-10-P2', 'Okt periode 2', '2026-10-15', '2026-10-31'], ['2026-11-P1', 'Nov periode 1', '2026-11-01', '2026-11-14'], ['2026-11-P2', 'Nov periode 2', '2026-11-15', '2026-11-30']] as [$code, $name, $from, $to]) {
            $hl->periods()->create(['code' => $code, 'name' => $name, 'starts_on' => $from, 'ends_on' => $to]);
        }
        $this->actingAs($u = User::create(['name' => 'Pemilik', 'email' => 'o@test', 'password' => 'x', 'is_owner' => true]));

        return $u;
    }

    private function body(array $over = []): array
    {
        return $over + ['code' => 'H2', 'name' => 'Hauling Dua', 'short' => 'H2', 'kind' => 'HL', 'start_period' => '2026-11-P1'];
    }

    public function test_the_owner_sees_the_page(): void
    {
        $this->owner();
        $this->get('/perusahaan')->assertOk()->assertInertia(fn (Page $p) => $p->component('companies/index')
            ->has('companies', 2)->where('companies.0.code', 'HL')->where('companies.0.periods', 3)->has('periodCodes', 3)->where('periodCodes.0.value', '2026-11-P2'));
    }

    public function test_an_accountant_and_a_kepala_get_403(): void
    {
        $this->owner();
        $this->actingAs(User::create(['name' => 'Akuntan', 'email' => 'a@test', 'password' => 'x', 'is_accountant' => true]));
        $this->get('/perusahaan')->assertForbidden();
        $this->post('/perusahaan', $this->body())->assertForbidden();
        $k = User::create(['name' => 'Kepala', 'email' => 'k@test', 'password' => 'x']);
        $k->companies()->attach(Company::where('code', 'HL')->first(), ['role' => 'kepala']);
        $this->actingAs($k)->get('/perusahaan')->assertForbidden();
        $this->assertSame(2, Company::count());
    }

    public function test_a_new_hauling_company_gets_the_periods_from_the_chosen_one_on(): void
    {
        $this->owner();
        $this->post('/perusahaan', $this->body())->assertSessionHas('success');
        $h2 = Company::where('code', 'H2')->first();
        $this->assertSame('HL', $h2->kind);
        $got = \App\Models\Period::withoutGlobalScopes()->where('company_id', $h2->id)->orderBy('starts_on')->get();
        $this->assertSame(['2026-11-P1', '2026-11-P2'], $got->pluck('code')->all());
        $this->assertSame(['2026-11-01', '2026-11-15'], $got->map(fn ($p) => $p->starts_on->toDateString())->all());
        $this->assertSame(['2026-11-14', '2026-11-30'], $got->map(fn ($p) => $p->ends_on->toDateString())->all());

        $this->get('/H2')->assertOk();
        $this->get('/H2/kasir')->assertNotFound();
    }

    public function test_a_new_bengkel_gets_every_truck_as_an_internal_vehicle(): void
    {
        $this->owner();
        $hl = Company::where('code', 'HL')->first();
        foreach (['T1', 'T2'] as $code) {
            Truck::withoutGlobalScopes()->create(['company_id' => $hl->id, 'code' => $code, 'plate' => $code]);
        }
        $this->post('/perusahaan', $this->body(['code' => 'W2', 'name' => 'Bengkel Dua', 'kind' => 'WS']))->assertSessionHas('success');
        $w2 = Company::where('code', 'W2')->first();
        $v = Vehicle::withoutGlobalScopes()->where('company_id', $w2->id)->get();
        $this->assertSame(['T1', 'T2'], $v->pluck('code')->sort()->values()->all());
        $this->assertSame(['internal'], $v->pluck('type')->unique()->all());
    }

    public function test_a_bad_or_taken_code_is_refused(): void
    {
        $this->owner();
        $this->post('/perusahaan', $this->body(['code' => 'h-2']))->assertSessionHasErrors('code');
        $this->post('/perusahaan', $this->body(['code' => 'HL']))->assertSessionHasErrors('code');
        $this->post('/perusahaan', $this->body(['start_period' => 'nope']))->assertSessionHasErrors('start_period');
        $this->assertSame(2, Company::count());
    }

    public function test_update_changes_the_name_but_not_the_code(): void
    {
        $this->owner();
        $hl = Company::where('code', 'HL')->first();
        $this->put("/perusahaan/{$hl->id}", ['name' => 'Baru', 'short' => 'B', 'code' => 'ZZ', 'kind' => 'KT'])->assertSessionHas('success');
        $hl->refresh();
        $this->assertSame(['Baru', 'HL', 'HL'], [$hl->name, $hl->code, $hl->kind]);
    }
}
