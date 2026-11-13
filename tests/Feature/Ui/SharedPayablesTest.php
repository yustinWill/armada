<?php

namespace Tests\Feature\Ui;

use App\Models\ChangeLog;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Purchase;
use App\Models\PurchasePayment;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** Hutang (user, 2026-11-04): what is owed per supplier, paying it down, and a purchase can't drop below what was paid. */
class SharedPayablesTest extends TestCase
{
    use RefreshDatabase;

    private Company $ws;

    private Contact $supplier;

    private Item $oli;

    private User $kepala;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-11-04 10:00');
        $this->ws = Company::create(['code' => 'WS', 'name' => 'Bengkel WSTA', 'short' => 'Bengkel']);
        Company::create(['code' => 'KT', 'name' => 'Kantin', 'short' => 'Kantin']);
        Company::create(['code' => 'HL', 'name' => 'Armada Hauling', 'short' => 'Hauling']);
        $this->supplier = Contact::create(['code' => 'S-01', 'name' => 'Toko Jaya', 'is_supplier' => true]);
        $this->oli = Item::create(['company_id' => $this->ws->id, 'code' => 'BR-1', 'name' => 'Oli', 'kind' => 'part', 'unit' => 'ltr']);
        $this->kepala = User::create(['name' => 'Kepala', 'email' => 'k@test', 'password' => 'x']);
        $this->kepala->companies()->attach($this->ws->id, ['role' => 'kepala']);
        $this->actingAs($this->kepala);
    }

    private function purchase(array $over = []): Purchase
    {
        return Purchase::create($over + [
            'company_id' => $this->ws->id, 'number' => 'PB-2610-0001', 'date' => '2026-10-01', 'contact_id' => $this->supplier->id,
            'payment' => 'credit', 'due_on' => '2026-10-20', 'total' => 1000000,
        ]);
    }

    public function test_a_credit_purchase_is_aged_and_paid_down_to_lunas(): void
    {
        $p = $this->purchase();
        $this->purchase(['number' => 'PB-2610-0002', 'payment' => 'cash', 'due_on' => null]); // cash is never owed

        $this->get('/WS/hutang')->assertInertia(fn (Page $page) => $page->component('shared/payables')
            ->has('aging', 1)->where('aging.0.total', 1000000)->where('aging.0.d30', 1000000)
            ->has('groups', 1)->where('groups.0.rows.0.age', 'lewat 15 hari'));

        $this->post("/WS/hutang/{$p->id}/bayar", ['date' => '2026-11-04', 'amount' => 1000001])->assertSessionHasErrors('amount');
        $this->post("/WS/hutang/{$p->id}/bayar", ['date' => '2026-11-04', 'amount' => 400000, 'note' => 'BCA'])->assertSessionHas('success');
        $this->get('/WS/hutang')->assertInertia(fn (Page $page) => $page->where('aging.0.total', 600000)->where('groups.0.rows.0.paid', 400000));

        $this->post("/WS/hutang/{$p->id}/bayar", ['date' => '2026-11-04', 'amount' => 600000])->assertSessionHas('success');
        $this->post("/WS/hutang/{$p->id}/bayar", ['date' => '2026-11-04', 'amount' => 1])->assertStatus(409);
        $this->get('/WS/hutang')->assertInertia(fn (Page $page) => $page->has('aging', 0)->has('groups', 0));
        $this->get('/WS/hutang?tab=paid')->assertInertia(fn (Page $page) => $page->where('groups.0.rows.0.age', 'Lunas'));
    }

    public function test_a_wrong_payment_is_deleted_and_owed_again_unless_locked(): void
    {
        $p = $this->purchase();
        $other = $this->purchase(['number' => 'PB-2610-0002']);
        $wrong = $p->payments()->create(['date' => '2026-10-10', 'amount' => 1000000]);

        $this->delete("/WS/hutang/{$other->id}/bayar/{$wrong->id}")->assertNotFound();
        $this->delete("/WS/hutang/{$p->id}/bayar/{$wrong->id}")->assertSessionHas('success', 'Pembayaran PB-2610-0001 dihapus.');
        $this->get('/WS/hutang')->assertInertia(fn (Page $page) => $page->where('aging.0.total', 2000000));
        $this->assertTrue(ChangeLog::where('action', 'deleted')->where('subject_type', PurchasePayment::class)->exists());

        $old = $p->payments()->create(['date' => '2026-10-10', 'amount' => 1]);
        $this->ws->update(['locked_until' => '2026-10-31']);
        $this->delete("/WS/hutang/{$p->id}/bayar/{$old->id}")->assertStatus(409);
        $this->assertModelExists($old);
    }

    public function test_a_paid_purchase_cannot_go_below_what_was_paid(): void
    {
        $p = $this->purchase();
        $p->payments()->create(['date' => '2026-10-10', 'amount' => 500000]);
        $line = ['item_id' => $this->oli->id, 'qty' => 1];
        $form = ['date' => '2026-10-01', 'contact_id' => $this->supplier->id, 'payment' => 'credit', 'due_on' => '2026-10-20'];

        $this->put("/WS/pembelian/{$p->id}", $form + ['lines' => [$line + ['price' => 100000]]])->assertSessionHasErrors('payment');
        $this->put("/WS/pembelian/{$p->id}", ['payment' => 'cash', 'due_on' => null] + $form + ['lines' => [$line + ['price' => 900000]]])->assertSessionHasErrors('payment');
        $this->assertSame(1000000.0, $p->fresh()->total); // rolled back, stock too
    }

    public function test_only_who_handles_payments_sees_hutang(): void
    {
        $admin = User::create(['name' => 'Admin', 'email' => 'a@test', 'password' => 'x']);
        $admin->companies()->attach($this->ws->id, ['role' => 'admin']);
        $this->actingAs($admin)->get('/WS/hutang')->assertForbidden();
        $this->actingAs($this->kepala)->get('/HL/hutang')->assertNotFound();
    }
}
