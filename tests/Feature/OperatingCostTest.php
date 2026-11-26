<?php

namespace Tests\Feature;

use App\Models\ChangeLog;
use App\Models\Company;
use App\Models\Period;
use App\Models\Shared\OperatingCost;
use App\Models\User;
use App\Services\Owner\Figures;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Biaya Operasional (user, 2026-11-11): Bengkel and Kantin running costs, recorded by Kepala or Akuntan, a beban in Laba Rugi. */
class OperatingCostTest extends TestCase
{
    use RefreshDatabase;

    private Period $period;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->period = Period::withoutGlobalScopes()->where('company_id', Company::where('code', 'KT')->value('id'))->where('code', '2026-09-P2')->first(); // the seed's own costs are in Oct and Nov
    }

    private function as(string $email): static
    {
        return $this->actingAs(User::where('email', $email)->first());
    }

    private function cost(array $override = []): array
    {
        return $override + ['date' => $this->period->starts_on->toDateString(), 'kind' => 'electricity', 'amount' => 50000, 'note' => 'PLN'];
    }

    public function test_kepala_and_akuntan_record_kasir_neither_sees_nor_records_and_hauling_has_none(): void
    {
        $this->as('kantin@armada.test')->post('/KT/biaya-operasional', $this->cost())->assertSessionHas('success');
        $this->as('akuntan@armada.test')->post('/KT/biaya-operasional', $this->cost(['kind' => 'rent', 'amount' => 300000]))->assertSessionHas('success');
        $this->assertSame(['BO'], OperatingCost::withoutGlobalScopes()->pluck('number')->map(fn ($n) => substr($n, 0, 2))->unique()->values()->all());
        $this->assertSame(2, OperatingCost::withoutGlobalScopes()->where('company_id', $this->period->company_id)->where('date', $this->period->starts_on->toDateString())->count());

        $kasir = User::whereHas('companies', fn ($q) => $q->where('role', 'kasir'))->first();
        $this->actingAs($kasir)->get('/KT/biaya-operasional')->assertForbidden();
        $this->post('/KT/biaya-operasional', $this->cost())->assertForbidden();
        $this->as('hauling@armada.test')->get('/HL/biaya-operasional')->assertNotFound();
        $this->as('bengkel@armada.test')->get('/WS/biaya-operasional')->assertOk()->assertInertia(fn (Page $p) => $p->component('shared/costs/index')->has('costs.data', OperatingCost::withoutGlobalScopes()->where('company_id', Company::where('code', 'WS')->value('id'))->count()) /* the seed's own */);
    }

    public function test_it_is_a_beban_in_both_laba_rugi_pages(): void
    {
        $this->as('kantin@armada.test')->post('/KT/biaya-operasional', $this->cost());
        $this->post('/KT/biaya-operasional', $this->cost(['kind' => 'rent', 'amount' => 300000]));

        $beban = app(Figures::class)->pnl('KT', $this->period->code)['beban'];
        $this->assertContains(['Biaya operasional · Listrik', 50000.0], $beban);
        $this->assertContains(['Biaya operasional · Sewa', 300000.0], $beban);

        $this->get("/KT/laba-rugi?period={$this->period->id}")->assertInertia(fn (Page $p) => $p
            ->where('total.costs', fn ($v) => (float) $v === 350000.0)
            ->where('total.net', fn ($net) => abs($net - ($p->toArray()['props']['total']['margin'] - $p->toArray()['props']['total']['salaries'] - 350000)) < 0.01));
    }

    public function test_change_and_delete_are_logged_and_the_lock_applies(): void
    {
        $this->as('akuntan@armada.test')->post('/KT/biaya-operasional', $this->cost());
        $cost = OperatingCost::withoutGlobalScopes()->where('note', 'PLN')->sole();
        $this->put("/KT/biaya-operasional/{$cost->id}", $this->cost(['amount' => 75000]))->assertSessionHas('success');
        $this->assertSame(75000.0, $cost->fresh()->amount);
        $this->assertSame(['created', 'updated'], ChangeLog::where('subject_type', OperatingCost::class)->orderBy('id')->pluck('action')->all());

        Company::find($cost->company_id)->update(['locked_until' => $cost->date->toDateString()]);
        $this->delete("/KT/biaya-operasional/{$cost->id}");
        $this->assertTrue(OperatingCost::withoutGlobalScopes()->whereKey($cost->id)->exists(), 'locked: not deleted');
    }
}
