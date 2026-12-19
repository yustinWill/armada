<?php

namespace Tests\Feature;

use App\Models\Company;
use App\Models\Hauling\Expense;
use App\Models\Hauling\Truck;
use App\Models\Item;
use App\Models\User;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use App\Support\BusinessTime;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** A second company of each kind (user, 2026-12-11): H2, W2 and K2 work as HL, WS and KT do, and the owner's figures count them. */
class CompanyKindTest extends TestCase
{
    use RefreshDatabase;

    /** @var array<string, Company> */
    private array $co = [];

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-11-20 02:00');
        foreach (['HL' => 'HL', 'WS' => 'WS', 'KT' => 'KT', 'H2' => 'HL', 'W2' => 'WS', 'K2' => 'KT'] as $code => $kind) {
            $this->co[$code] = Company::create(['code' => $code, 'kind' => $kind, 'name' => "Perusahaan {$code}", 'short' => $code]);
            $this->co[$code]->periods()->create(['code' => '2026-11-P2', 'name' => 'Nov periode 2', 'starts_on' => '2026-11-15', 'ends_on' => '2026-11-30']);
        }
        $this->actingAs(User::create(['name' => 'Pemilik', 'email' => 'o@test', 'password' => 'x', 'is_owner' => true]));
    }

    public function test_the_first_company_of_a_kind_gets_its_kind_from_its_code(): void
    {
        $this->assertSame(['HL', 'WS', 'KT', 'HL', 'WS', 'KT'], array_values(array_map(fn ($c) => $c->fresh()->kind, $this->co)));
        $this->assertSame(['HL', 'H2', 'WS', 'W2', 'KT', 'K2'], Company::listed()->pluck('code')->all());
    }

    public function test_a_company_opens_the_pages_of_its_kind_only(): void
    {
        foreach (['H2' => ['/surat-tugas', '/truk'], 'W2' => ['/work-order', '/barang'], 'K2' => ['/kasir', '/barang']] as $code => $paths) {
            $this->get("/{$code}")->assertOk();
            foreach ($paths as $path) {
                $this->get("/{$code}{$path}")->assertOk();
            }
        }
        $this->get('/H2/kasir')->assertNotFound();
        $this->get('/H2/barang')->assertNotFound();
        $this->get('/W2/kasir')->assertNotFound();
        $this->get('/W2/surat-tugas')->assertNotFound();
        $this->get('/K2/work-order')->assertNotFound();
        $this->get('/W2')->assertInertia(fn (Page $p) => $p->component('workshop/dashboard')
            ->where('company.kind', 'WS')->where('nav', fn ($nav) => collect($nav)->pluck('group')->contains('Persediaan')));
    }

    public function test_a_job_bills_the_hauling_that_runs_the_truck_and_the_owner_counts_both(): void
    {
        $truck = Truck::create(['company_id' => $this->co['H2']->id, 'code' => 'KT 9']);
        $this->assertSame(2, Vehicle::withoutGlobalScopes()->where('code', 'KT 9')->where('type', 'internal')->count(), 'a vehicle in every Bengkel');

        $vehicle = Vehicle::withoutGlobalScopes()->where('company_id', $this->co['W2']->id)->where('code', 'KT 9')->sole();
        $service = Item::create(['company_id' => $this->co['W2']->id, 'code' => 'SV-1', 'name' => 'Servis', 'kind' => 'service', 'sell_price' => 300000]);
        $wo = WorkOrder::create(['company_id' => $this->co['W2']->id, 'number' => 'WO-1', 'vehicle_id' => $vehicle->id, 'payment' => 'credit',
            'in_at' => BusinessTime::at('2026-11-16 08:00'), 'out_at' => BusinessTime::at('2026-11-16 16:00')]);
        $wo->lines()->create(['item_id' => $service->id, 'qty' => 1, 'price' => 300000]);
        $wo->post();

        $bill = Expense::withoutGlobalScopes()->sole();
        $this->assertSame([$this->co['H2']->id, $truck->id, 300000.0], [$bill->company_id, $bill->truck_id, (float) $bill->amount]);
        $this->assertSame('[H2] Perusahaan H2', $wo->fresh()->bill_to);

        $this->post('/HL/truk', ['code' => 'KT 9'])->assertSessionHasErrors('code'); // one code, one truck, across every Hauling
        $this->get('/W2?view=range&from=2026-11-15&to=2026-11-30')->assertInertia(fn (Page $p) => $p->where('kpis.toHauling', 300000));
        $this->get('/WS?view=range&from=2026-11-15&to=2026-11-30')->assertInertia(fn (Page $p) => $p->where('kpis.toHauling', 0));

        app()->forgetInstance(Company::CURRENT); // the owner pages run with no company bound, as a fresh request does
        $this->get('/pemilik?periode=2026-11-P2')->assertInertia(fn (Page $p) => $p
            ->where('perCompany', fn ($rows) => collect($rows)->pluck('code')->all() === ['HL', 'H2', 'WS', 'W2', 'KT', 'K2']
                && collect($rows)->firstWhere('code', 'W2')['sales'] == 300000 && collect($rows)->firstWhere('code', 'WS')['sales'] == 0)
            ->where('companyList.1', ['code' => 'H2', 'name' => 'Perusahaan H2', 'short' => 'H2', 'kind' => 'HL'])
            ->has('aging', 6));
        $this->get('/pemilik/laba-rugi?periode=2026-11-P2')->assertInertia(fn (Page $p) => $p->where('intercompany', 300000)
            ->where('perCompany', fn ($rows) => collect(collect($rows)->firstWhere('code', 'H2')['pnl']['hpp'])->firstWhere(0, 'Bengkel internal')[1] == 300000
                && collect(collect($rows)->firstWhere('code', 'HL')['pnl']['hpp'])->firstWhere(0, 'Bengkel internal')[1] == 0
                && collect($rows)->firstWhere('code', 'W2')['pnl']['pendapatan'][1][1] == 300000));
    }
}
