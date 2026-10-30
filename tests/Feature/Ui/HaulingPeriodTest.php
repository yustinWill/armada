<?php

namespace Tests\Feature\Ui;

use App\Models\Deduction;
use App\Models\Hauling\Expense;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\InvoicePayment;
use App\Models\Hauling\Settlement;
use App\Models\Hauling\Slip;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Page;
use Tests\Feature\Hauling\HaulingFixture;
use Tests\TestCase;

/** Slips, settlements and invoices on the new pages. */
class HaulingPeriodTest extends TestCase
{
    use HaulingFixture, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->world();
        $user = User::create(['name' => 'Admin', 'email' => 'h@test', 'password' => 'x']);
        $user->companies()->attach($this->hl, ['role' => 'kepala']);
        $this->actingAs($user);
        $this->trip($this->own, '2026-09-10');                                    // 2.000.000 income, wage 150.000
        $this->trip($this->partnerTruck, '2026-09-11');                           // 2.000.000 income, wage 100.000
        Expense::record(['date' => '2026-09-12', 'truck_id' => $this->partnerTruck->id, 'kind' => 'tire', 'amount' => 2500000], $this->hl->id);
    }

    public function test_slips(): void
    {
        Deduction::create(['company_id' => $this->hl->id, 'contact_id' => $this->driver->id, 'date' => '2026-09-20', 'amount' => 45000, 'source' => 'kantin_sale', 'note' => 'Kantin']);
        $this->post('/HL/slip-sopir/buat', ['period_id' => $this->sep->id])->assertSessionHas('success');
        $this->post('/HL/slip-sopir/buat', ['period_id' => $this->sep->id])->assertSessionHas('error'); // nothing new
        $slip = Slip::sole();
        $this->get("/HL/slip-sopir?period={$this->sep->id}")->assertInertia(fn (Page $p) => $p->component('hauling/slips/index')
            ->has('slips.data', 1)->where('totals.net', 155000));
        $this->get("/HL/slip-sopir/{$slip->id}")->assertInertia(fn (Page $p) => $p->component('hauling/slips/show')->has('slip.trips', 2)
            ->has('slip.deductionRows', 1)->where('slip.deductionRows.0.amount', 45000)); // the netted potong is listed
        $this->post("/HL/slip-sopir/{$slip->id}/bayar")->assertSessionHas('success');
        $this->assertNotNull($slip->fresh()->paid_at);
    }

    public function test_settlements_carry_a_loss_and_refuse_to_pay_it(): void
    {
        $this->post('/HL/settlement-mitra/buat', ['period_id' => $this->sep->id])->assertSessionHas('success');
        $s = Settlement::sole();
        $this->assertSame(2000000.0 - 100000 - 2500000 - 300000, $s->net); // −900.000 after the 300.000 DP
        $this->get("/HL/settlement-mitra/{$s->id}")->assertInertia(fn (Page $p) => $p->component('hauling/settlements/show')->has('settlement.lines', 1));
        $this->post("/HL/settlement-mitra/{$s->id}/bayar")->assertStatus(409);
    }

    public function test_invoices_and_payments(): void
    {
        $this->post('/HL/tagihan/buat', ['period_id' => $this->sep->id])->assertSessionHas('success');
        $invoice = Invoice::sole();
        $this->post("/HL/tagihan/{$invoice->id}/bayar", ['date' => '2026-10-05', 'method' => 'transfer', 'amount' => 5000000])->assertSessionHasErrors('amount');
        $this->post("/HL/tagihan/{$invoice->id}/bayar", ['date' => '2026-10-05', 'method' => 'offset', 'amount' => 1000000])->assertSessionHas('success');
        $this->get('/HL/tagihan')->assertInertia(fn (Page $p) => $p->component('hauling/invoices/index')
            ->where('invoices.data.0.balance', 3000000)->where('invoices.data.0.status', 'Sebagian')->where('totals.receivable', 3000000));
        $this->get("/HL/tagihan/{$invoice->id}")->assertInertia(fn (Page $p) => $p->component('hauling/invoices/show')->has('byRoute', 1)->has('payments', 1));
        $this->delete("/HL/tagihan/{$invoice->id}/bayar/".InvoicePayment::sole()->id)->assertSessionHas('success');
        $this->assertSame(4000000.0, $invoice->fresh()->balance());
    }
}
