<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Hauling\FuelClaim;
use App\Models\User;
use App\Support\Access;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Page;
use Tests\Feature\Hauling\HaulingFixture;
use Tests\TestCase;

/** The fixed roles (App\Support\Access): what each may open and do. */
class RolesTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    private function user(string $email, ?string $role, ?Company $company = null, array $flags = []): User
    {
        $u = User::create(['name' => ucfirst(strtok($email, '@')), 'email' => $email, 'password' => 'x'] + $flags);
        $company && $u->companies()->attach($company, ['role' => $role]);

        return $u;
    }

    public function test_every_company_route_maps_to_a_known_ability(): void
    {
        foreach (Route::getRoutes() as $r) {
            if (str_starts_with($r->uri(), '{company')) {
                $ability = Access::ability((string) $r->getName(), $r->methods()[0]);
                $this->assertArrayHasKey($ability, Access::ABILITIES, "{$r->getName()} -> {$ability}");
            }
        }
        $this->assertSame('approve', Access::ability('hauling.fuel-claims.approve', 'POST'));
        $this->assertSame('entry', Access::ability('some.new.store', 'POST'), 'a new write is entry by default');
    }

    public function test_admin_enters_but_does_not_approve_or_change_masters(): void
    {
        $this->world();
        $this->actingAs($this->user('a@test', 'admin', $this->hl));
        $this->post('/HL/surat-tugas', ['date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id,
            'route_id' => $this->route->id, 'customer_id' => $this->customer->id])->assertSessionHas('success');
        $claim = FuelClaim::create(['company_id' => $this->hl->id, 'number' => 'KS-1', 'date' => '2026-09-10', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id, 'port_liters' => 10]);

        $this->post("/HL/klaim-solar/{$claim->id}/setujui")->assertForbidden();
        $this->post('/HL/klaim-solar/setujui', ['ids' => [$claim->id]])->assertForbidden();
        $this->post("/HL/klaim-solar/{$claim->id}/setujui", [], ['X-Inertia' => 'true'])->assertRedirect()->assertSessionHas('error'); // a toast on the page
        $this->get('/HL/truk')->assertOk()->assertInertia(fn (Page $p) => $p->where('role', 'Admin')->where('can', ['view', 'entry', 'kasir', 'reports']));
        $this->post('/HL/truk', ['code' => 'X'])->assertForbidden();
        $this->post('/HL/slip-sopir/buat', ['period_id' => $this->sep->id])->assertForbidden();
        $this->get('/pengguna')->assertForbidden();
    }

    public function test_kasir_only_cashier_and_accountant_finance_only(): void
    {
        $this->world();
        $kt = Company::create(['code' => 'KT', 'name' => 'Kantin', 'short' => 'Kantin']);
        Company::create(['code' => 'WS', 'name' => 'Bengkel', 'short' => 'Bengkel']); // the owner pages read all three
        $this->actingAs($this->user('k@test', 'kasir', $kt));
        $this->get('/KT/kasir')->assertOk()->assertInertia(fn (Page $p) => $p->where('nav', fn ($nav) => collect($nav)->flatMap(fn ($g) => collect($g['items'])->pluck('label'))
            ->contains('Kasir') && ! collect($nav)->flatMap(fn ($g) => collect($g['items'])->pluck('label'))->contains('Laba Rugi')));
        $this->get('/KT/laba-rugi')->assertForbidden();
        $this->get('/HL')->assertNotFound();

        $this->actingAs($this->user('akuntan@test', null, null, ['is_accountant' => true]));
        $this->get('/HL')->assertOk()->assertInertia(fn (Page $p) => $p->where('role', 'Akuntan')->has('companies', 3));
        $this->post('/HL/slip-sopir/buat', ['period_id' => $this->sep->id])->assertRedirect(); // allowed (nothing to make)
        $this->post('/HL/surat-tugas', [])->assertForbidden();
        $this->get('/pemilik')->assertOk()->assertInertia(fn (Page $p) => $p->where('groupUrl', url('/pemilik')) // "Semua"
            ->where('companies.0.short', 'Hauling')); // the switch's list is not shadowed by a page prop
    }

    public function test_the_owner_manages_users_and_roles(): void
    {
        $this->world();
        $this->actingAs($this->user('o@test', null, null, ['is_owner' => true]));
        $this->get('/pengguna')->assertOk()->assertInertia(fn (Page $p) => $p->component('users/index')->has('users', 1));
        $this->post('/pengguna', ['name' => 'Rina', 'email' => 'rina@test', 'password' => 'rahasia123', 'group' => '', 'roles' => ['HL' => 'admin']])->assertSessionHas('success');
        $rina = User::where('email', 'rina@test')->sole();
        $this->assertSame('admin', Access::role($rina, $this->hl));
        $this->post('/pengguna', ['name' => 'Tanpa', 'email' => 'tanpa@test', 'password' => 'rahasia123', 'group' => '', 'roles' => []])->assertSessionHasErrors('group');
        $this->put("/pengguna/{$rina->id}", ['name' => 'Rina', 'email' => 'rina@test', 'group' => 'accountant', 'roles' => ['HL' => 'admin']])->assertSessionHas('success');
        $this->assertSame([true, 0], [$rina->fresh()->is_accountant, $rina->fresh()->companies()->count()]);
    }
}
