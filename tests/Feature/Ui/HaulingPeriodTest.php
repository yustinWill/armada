<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Hauling\Expense;
use App\Models\Hauling\FuelClaim;
use App\Models\Hauling\Invoice;
use App\Models\Hauling\InvoicePayment;
use App\Models\Hauling\Settlement;
use App\Models\Hauling\Slip;
use App\Models\Kantin\Sale;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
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

    /** Open kantin kredit of $contact, in its own company as the kantin keeps it. */
    private function kantinCredit(Contact $contact, string $date, float $total): Sale
    {
        $kt = Company::firstOrCreate(['code' => Company::KANTIN], ['name' => 'Kantin', 'short' => 'Kantin']);

        return Sale::withoutGlobalScopes()->create(['company_id' => $kt->id, 'number' => 'KS-'.uniqid(), 'date' => $date, 'contact_id' => $contact->id, 'payment' => 'credit', 'total' => $total]);
    }

    public function test_slips(): void
    {
        $sale = $this->kantinCredit($this->driver, '2026-09-20', 45000);
        $later = $this->kantinCredit($this->driver, '2026-10-02', 7000); // after the period: not this slip's
        $this->get("/HL/slip-sopir?kantin_period={$this->sep->id}")->assertInertia(fn (Page $p) => $p->missing('kantin')->reloadOnly('kantin', fn (Page $r) => $r
            ->where('kantin.period', (string) $this->sep->id)->where('kantin.people', [['id' => $this->driver->id, 'label' => $this->driver->label, 'amount' => 45000]])));
        $this->post('/HL/slip-sopir/buat', ['period_id' => $this->sep->id, 'kantin' => [$this->driver->id]])->assertSessionHas('success');
        $this->assertNotNull($sale->fresh()->paid_at);
        $this->assertNull($later->fresh()->paid_at);
        $this->assertSame('slip:'.Slip::sole()->id, Deduction::withoutGlobalScopes()->sole()->settled_by);
        $this->post('/HL/slip-sopir/buat', ['period_id' => $this->sep->id])->assertSessionHas('error'); // nothing new
        $slip = Slip::sole();
        FuelClaim::create(['company_id' => $this->hl->id, 'number' => 'KS-W', 'date' => '2026-09-20', 'truck_id' => $this->own->id, 'driver_id' => $this->driver->id, 'port_liters' => 10]);
        $this->get('/HL/slip-sopir')->assertInertia(fn (Page $p) => $p->where("waiting.{$this->sep->id}", 1)); // the dialog warns: decided later, cut from the next slip
        $this->get("/HL/slip-sopir?period={$this->sep->id}")->assertInertia(fn (Page $p) => $p->component('hauling/slips/index')
            ->has('slips.data', 1)->where('totals.net', 155000));
        $this->get("/HL/slip-sopir/{$slip->id}")->assertInertia(fn (Page $p) => $p->component('hauling/slips/show')->has('slip.trips', 2)
            ->has('slip.deductionRows', 1)->where('slip.deductionRows.0.amount', 45000)); // the netted potong is listed
        $this->post("/HL/slip-sopir/{$slip->id}/bayar")->assertSessionHas('success');
        $this->assertNotNull($slip->fresh()->paid_at);
        $this->post("/HL/slip-sopir/{$slip->id}/batal-bayar")->assertSessionHas('success'); // a mistaken press is taken back
        $this->assertNull($slip->fresh()->paid_at);
        $this->post("/HL/slip-sopir/{$slip->id}/batal-bayar")->assertStatus(409);
    }

    public function test_settlements_carry_a_loss_and_refuse_to_pay_it(): void
    {
        $sale = $this->kantinCredit($this->partner, '2026-09-20', 20000);
        $this->get("/HL/settlement-mitra?kantin_period={$this->sep->id}")->assertInertia(fn (Page $p) => $p->reloadOnly('kantin', fn (Page $r) => $r->where('kantin.people.0.id', $this->partner->id)));
        $this->post('/HL/settlement-mitra/buat', ['period_id' => $this->sep->id])->assertSessionHas('success'); // not ticked
        $s = Settlement::sole();
        $this->assertSame(2000000.0 - 100000 - 2500000 - 300000, $s->net); // −900.000 after the 300.000 DP
        $this->assertNull($sale->fresh()->paid_at); // still kantin kredit
        $this->get("/HL/settlement-mitra/{$s->id}")->assertInertia(fn (Page $p) => $p->component('hauling/settlements/show')->has('settlement.lines', 1)->where('settlement.gaps', []));
        $this->post("/HL/settlement-mitra/{$s->id}/bayar")->assertStatus(409);

        $s->update(['paid_at' => now()]); // marked paid by mistake (here by hand: a loss can't be paid)
        $this->post("/HL/settlement-mitra/{$s->id}/batal-bayar")->assertSessionHas('success');
        $this->assertNull($s->fresh()->paid_at);
        $this->post("/HL/settlement-mitra/{$s->id}/batal-bayar")->assertStatus(409);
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

    /** Closing is optional (user, 2026-11-23): 7 days after a period ends, the Periode page says it isn't locked (not the Dasbor since 2026-11-26). */
    public function test_an_unlocked_period_is_flagged_a_week_after_it_ends(): void
    {
        $overdue = fn (string $url) => $this->get($url)->viewData('page')['props']['overdueClose'];
        Carbon::setTestNow('2026-10-06 10:00');                                   // Sep ended 6 days ago
        $this->assertNull($overdue('/HL/periode'));

        Carbon::setTestNow('2026-10-07 10:00');
        $flag = $overdue('/HL/periode');
        $this->assertSame(['Sep'], $flag['periods']);
        $this->assertSame('2026-09-30', $flag['until']);
        $this->assertGreaterThan(0, $flag['open'], 'no slip, settlement or tagihan yet');
        $this->assertNull($overdue('/HL'), 'not on the Dasbor');
        $this->assertNull($overdue('/HL/surat-tugas'), 'only on the Periode page');

        $admin = User::create(['name' => 'Entry', 'email' => 'e@test', 'password' => 'x']);
        $admin->companies()->attach($this->hl, ['role' => 'admin']);
        $this->actingAs($admin);
        $this->assertNull($overdue('/HL/periode'), 'Admin does not handle periods');

        $this->hl->update(['locked_until' => '2026-09-30']);
        $this->actingAs(User::where('email', 'h@test')->sole());
        $this->assertNull($overdue('/HL/periode'));
    }
}
