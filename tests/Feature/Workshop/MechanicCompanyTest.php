<?php

namespace Tests\Feature\Workshop;

use App\Models\Company;
use App\Models\Contact;
use App\Models\User;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** A mechanic works in the Bengkel(s) ticked on Mekanik (user, 2026-12-19); each Bengkel lists only its own. */
class MechanicCompanyTest extends TestCase
{
    use RefreshDatabase;

    private Company $ws;

    private Company $w2;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-11-20 02:00');
        $this->ws = Company::create(['code' => 'WS', 'name' => 'Bengkel WSTA', 'short' => 'Bengkel']);
        $this->w2 = Company::create(['code' => 'W2', 'kind' => 'WS', 'name' => 'Bengkel Borneo', 'short' => 'Bengkel B']);
        foreach ([$this->ws, $this->w2] as $c) {
            $c->periods()->create(['code' => '2026-11-P2', 'name' => 'Nov periode 2', 'starts_on' => '2026-11-15', 'ends_on' => '2026-11-30']);
        }
        $this->actingAs(User::create(['name' => 'Pemilik', 'email' => 'o@test', 'password' => 'x', 'is_owner' => true]));
    }

    private function mechanic(string $code, Company ...$at): Contact
    {
        $m = Contact::create(['code' => $code, 'name' => "Mekanik {$code}", 'is_mechanic' => true]); // no company bound: in none yet
        $m->bengkels()->sync(collect($at)->pluck('id'));

        return $m;
    }

    public function test_each_bengkel_lists_only_its_mechanics(): void
    {
        $this->mechanic('M-WS', $this->ws);
        $both = $this->mechanic('M-AB', $this->ws, $this->w2);
        $this->mechanic('M-W2', $this->w2);
        $labels = fn ($rows) => collect($rows)->pluck('label')->all();

        $this->get('/W2/work-order/baru')->assertInertia(fn (Page $p) => $p->where('options.mechanics', fn ($m) => $labels($m) === ['[M-AB] Mekanik M-AB', '[M-W2] Mekanik M-W2']));
        $this->get('/W2/papan-mekanik')->assertInertia(fn (Page $p) => $p->where('mechanics', fn ($m) => $labels($m) === ['[M-AB] Mekanik M-AB', '[M-W2] Mekanik M-W2']));
        $this->get('/WS')->assertInertia(fn (Page $p) => $p->where('mechanics', fn ($m) => collect($m)->pluck('code')->all() === ['M-AB', 'M-WS']));
        // the Mekanik page is the master: everyone, each with their Bengkel(s)
        $this->get('/W2/mekanik')->assertInertia(fn (Page $p) => $p->has('mechanics.data', 3)->where('here', $this->w2->id)
            ->where('mechanics.data', fn ($rows) => collect($rows)->firstWhere('code', 'M-AB')['bengkels'] == [$this->ws->id, $this->w2->id]));

        // moved to WS only, but still on an open W2 job: W2 keeps showing them until it is done
        app()->forgetInstance(Company::CURRENT);
        $both->bengkels()->sync([$this->ws->id]);
        $vehicle = Vehicle::withoutGlobalScopes()->create(['company_id' => $this->w2->id, 'code' => 'KT 1 AB', 'type' => 'external']);
        $wo = WorkOrder::withoutGlobalScopes()->create(['company_id' => $this->w2->id, 'number' => 'WO-1', 'vehicle_id' => $vehicle->id, 'in_at' => now(), 'payment' => 'cash']);
        $wo->mechanics()->attach($both->id);
        $this->get('/W2')->assertInertia(fn (Page $p) => $p->where('mechanics', fn ($m) => collect($m)->pluck('code')->all() === ['M-AB', 'M-W2']));
    }

    public function test_a_mechanic_made_in_a_bengkel_works_there(): void
    {
        $this->post('/W2/mekanik', ['code' => 'M-01', 'name' => 'Baru', 'bengkels' => [$this->w2->id]])->assertSessionHasNoErrors();
        $this->assertSame([$this->w2->id], Contact::firstWhere('code', 'M-01')->bengkels->pluck('id')->all());
        $this->post('/W2/mekanik', ['code' => 'M-02', 'name' => 'Tanpa bengkel', 'bengkels' => []])->assertSessionHasErrors('bengkels');

        // from Kontak inside a Bengkel: that Bengkel; from Kontak in another kind of company: none until set on Mekanik
        $this->post('/W2/kontak', ['code' => 'M-03', 'name' => 'Dari kontak', 'roles' => ['mechanic']])->assertSessionHasNoErrors();
        $this->assertSame([$this->w2->id], Contact::firstWhere('code', 'M-03')->bengkels->pluck('id')->all());
    }
}
