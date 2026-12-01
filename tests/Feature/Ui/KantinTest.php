<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Item;
use App\Models\Kantin\Sale;
use App\Models\Period;
use App\Models\Shared\Employee;
use App\Models\User;
use App\Services\Kantin\Debts;
use App\Services\Owner\Figures;
use App\Services\Stock;
use App\Support\BusinessTime;
use Database\Seeders\BaseSeeder;
use Database\Seeders\KantinSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** The new (Inertia) Kantin pages: Dasbor, Kasir, Penjualan, Siapa Berutang, Laba Rugi, and the sale posting behind the Kasir. */
class KantinTest extends TestCase
{
    use RefreshDatabase;

    private Company $kt;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(BaseSeeder::class);
        $this->kt = Company::where('code', Company::KANTIN)->first();
        Carbon::setTestNow('2026-10-05 10:00');
    }

    private function item(string $code): Item
    {
        return Item::withoutGlobalScopes()->where('company_id', $this->kt->id)->where('code', $code)->first();
    }

    private function asKantin(): static
    {
        return $this->actingAs(User::where('email', 'kantin@armada.test')->first());
    }

    public function test_a_credit_sale_from_the_kasir_posts_stock_at_moving_average_hpp_and_waits_as_kredit(): void
    {
        $milk = $this->item('BR-MILKU-STRAWBERRY'); // 77 opening @3000 + 12 bought @3000
        Stock::post($milk, '2026-10-01', 11, 4000, 'adjustment'); // now 100 on hand, value 311000 → average 3110
        $before = $milk->onHand();
        $buyer = Contact::where('code', 'K-02')->first();

        $this->asKantin()->post('/KT/kasir', ['date' => '2026-10-05', 'contact_id' => $buyer->id, 'payment' => 'credit',
            'lines' => [['item_id' => $milk->id, 'qty' => 2]]])->assertRedirect()->assertSessionHas('success', 'KS-2610-0001 tersimpan · Kredit · Rp 10.000');

        $sale = Sale::with('lines')->sole();
        $this->assertSame([10000.0, 6220.0, 3110.0], [$sale->total, $sale->hpp, $sale->lines[0]->cost]); // 2 × 5000 sell, 2 × 3110 HPP
        $this->assertSame($before - 2, $milk->onHand());
        $this->assertSame(0, Deduction::withoutGlobalScopes()->count()); // a pay run decides whether it is deducted

        $this->get('/KT/kasir')->assertInertia(fn (Page $page) => $page->component('kantin/kasir')
            ->where('date', '2026-10-05')->has('sales', 1)->where('sales.0.number', 'KS-2610-0001')->where('payments', ['cash' => 'Tunai', 'credit' => 'Kredit'])->where('sales.0.status', 'Kredit · belum dibayar')
            ->where('items.0.id', $milk->id) // the best seller first
            ->where('buyers', fn ($buyers) => collect($buyers)->firstWhere('value', $buyer->id)['credit'] == 10000));
    }

    public function test_a_walk_in_pays_cash_only_and_credit_waits_in_siapa_berutang_until_paid(): void
    {
        $tea = $this->item('BR-TEH-RIO');
        $this->asKantin();

        $this->post('/KT/kasir', ['date' => '2026-10-05', 'payment' => 'credit', 'lines' => [['item_id' => $tea->id, 'qty' => 1]]])
            ->assertSessionHasErrors(['contact_id' => 'Kredit perlu pembeli.']);
        $this->post('/KT/kasir', ['date' => '2026-10-05', 'payment' => 'potong', 'lines' => [['item_id' => $tea->id, 'qty' => 1]]])
            ->assertSessionHasErrors('payment'); // the kantin never decides potong gaji
        $this->post('/KT/kasir', ['date' => '2026-10-06', 'payment' => 'cash', 'lines' => [['item_id' => $tea->id, 'qty' => 1]]])->assertSessionHasErrors('date');
        $this->post('/KT/kasir', ['date' => '2026-10-05', 'payment' => 'cash', 'lines' => []])->assertSessionHasErrors('lines');
        $this->post('/KT/kasir', ['date' => '2026-10-05', 'payment' => 'cash', 'lines' => [['item_id' => $tea->id, 'qty' => 1]]])->assertSessionHas('success');
        $this->assertNull(Sale::sole()->contact_id);

        $buyer = Contact::where('code', 'D-03')->first();
        $this->post('/KT/kasir', ['date' => '2026-10-05', 'contact_id' => $buyer->id, 'payment' => 'credit', 'lines' => [['item_id' => $tea->id, 'qty' => 3]]]);
        $this->assertSame(0, Deduction::count());

        $this->get('/KT/siapa-berutang?contact='.$buyer->id)->assertInertia(fn (Page $page) => $page->component('kantin/debts/index')
            ->has('rows.data', 1)->where('rows.data.0.id', $buyer->id)->where('rows.data.0.credit', 3000)->where('rows.data.0.kind', 'Sopir')
            ->where('totals.credit', 3000)->missing('notes')
            ->reloadOnly('notes', fn (Page $reload) => $reload->has('notes.sales', 1)->where('notes.sales.0.status', 'Kredit · belum dibayar')));

        $this->post("/KT/siapa-berutang/{$buyer->id}/lunas")->assertSessionHas('success', "Pelunasan {$buyer->label} Rp 3.000 tersimpan.");
        $this->assertNotNull(Sale::where('payment', 'credit')->sole()->paid_at);
        $this->post("/KT/siapa-berutang/{$buyer->id}/lunas")->assertStatus(409);
        $this->get('/KT/siapa-berutang')->assertInertia(fn (Page $page) => $page->has('rows.data', 0));

        // a wrong pelunasan is undone from its row; a pay run's deduction (paid_at set too) is never offered nor touched
        $deducted = Sale::create(['company_id' => $tea->company_id, 'number' => 'KS-X', 'date' => '2026-10-05', 'contact_id' => $buyer->id, 'payment' => 'credit', 'total' => 500, 'paid_at' => now()]);
        Deduction::create(['company_id' => $deducted->company_id, 'contact_id' => $buyer->id, 'date' => '2026-10-05', 'amount' => 500, 'source' => 'kantin_sale', 'source_id' => $deducted->id]);
        $paidAt = Sale::where('number', '!=', 'KS-X')->where('payment', 'credit')->sole()->paid_at->toDateTimeString();
        $this->get('/KT/siapa-berutang')->assertInertia(fn (Page $page) => $page->has('settled', 1)
            ->where('settled.0', ['contactId' => $buyer->id, 'label' => $buyer->label, 'paidAt' => $paidAt, 'when' => '5 Okt 2026 18:00', 'notes' => 1, 'amount' => 3000]));
        $this->post("/KT/siapa-berutang/{$buyer->id}/batal-lunas", ['paid_at' => $paidAt])->assertSessionHas('success', "Pelunasan {$buyer->label} Rp 3.000 dibatalkan.");
        $this->post("/KT/siapa-berutang/{$buyer->id}/batal-lunas", ['paid_at' => $paidAt])->assertStatus(409);
        $this->assertNotNull($deducted->fresh()->paid_at);
        $this->get('/KT/siapa-berutang')->assertInertia(fn (Page $page) => $page->where('rows.data.0.credit', 3000)->has('settled', 0));
    }

    public function test_siapa_berutang_names_every_pay_run_that_can_deduct_the_kredit(): void
    {
        $tea = $this->item('BR-TEH-RIO');
        $staff = Contact::where('code', 'K-02')->first(); // Karyawan: cash only until a company puts them on Gaji Karyawan
        $driver = Contact::where('code', 'D-03')->first();
        $this->asKantin();
        foreach ([$staff, $driver] as $c) {
            $this->post('/KT/kasir', ['date' => '2026-10-05', 'contact_id' => $c->id, 'payment' => 'credit', 'lines' => [['item_id' => $tea->id, 'qty' => 1]]]);
        }
        $payrun = fn () => collect($this->get('/KT/siapa-berutang')->viewData('page')['props']['rows']['data'])->pluck('payrun', 'id');

        $this->assertSame([null, 'Slip sopir'], [$payrun()[$staff->id], $payrun()[$driver->id]]); // was "– (bayar tunai)" for every Karyawan
        Employee::withoutGlobalScopes()->create(['company_id' => Company::where('code', Company::WORKSHOP)->value('id'), 'contact_id' => $staff->id, 'base_pay' => 3000000]);
        $this->assertSame('Gaji karyawan', $payrun()[$staff->id]); // Payroll::post offers it (Kantin\Debts)
    }

    public function test_a_buyer_who_left_is_not_offered_at_the_till(): void
    {
        $buyer = Contact::where('code', 'D-03')->first();
        $buyer->update(['active' => false]);
        $this->asKantin()->get('/KT/kasir')->assertInertia(fn (Page $p) => $p->where('buyers', fn ($b) => ! collect($b)->contains('value', $buyer->id)));
        $this->post('/KT/kasir', ['date' => '2026-10-05', 'contact_id' => $buyer->id, 'payment' => 'credit', 'lines' => [['item_id' => $this->item('BR-TEH-RIO')->id, 'qty' => 1]]])
            ->assertSessionHasErrors('contact_id');
    }

    public function test_penjualan_lists_shows_and_cancels_but_not_a_sale_a_pay_run_deducted(): void
    {
        $this->seed(KantinSeeder::class);
        [$a, $b] = Sale::withoutGlobalScopes()->with('contact')->where('payment', 'credit')->whereNotNull('contact_id')->latest('id')->take(2)->get();
        $this->asKantin();

        $this->get('/KT/penjualan?tab=open&per_page=25')->assertInertia(fn (Page $page) => $page->component('kantin/sales/index')
            ->where('sales.total', Sale::withoutGlobalScopes()->where('payment', 'credit')->count())->where('filters.tab', 'open')
            ->where('sum', fn ($sum) => abs($sum - Sale::withoutGlobalScopes()->where('payment', 'credit')->sum('total')) < 0.01));
        $this->get('/KT/penjualan?q='.urlencode($a->contact->name))->assertInertia(fn (Page $page) => $page
            ->where('sales.data', fn ($rows) => collect($rows)->pluck('buyer')->unique()->values()->all() === [$a->contact->label]));
        $this->get("/KT/penjualan/{$a->id}")->assertInertia(fn (Page $page) => $page->component('kantin/sales/show')
            ->where('sale.number', $a->number)->has('sale.lines', $a->lines()->count())->where('sale.settled', false)
            ->where('sale.buyerCode', $a->contact->code)->where('sale.lines.0.itemId', $a->lines()->value('item_id'))); // the buyer and goods link to their pages

        $this->delete("/KT/penjualan/{$a->id}", ['to_list' => 1])->assertRedirect('/KT/penjualan')->assertSessionHas('success');
        $this->assertNull(Sale::find($a->id));

        Debts::include($b->contact_id, $b->date->toDateString()); // as a pay run with the buyer ticked
        $this->get('/KT/penjualan?tab=potong')->assertInertia(fn (Page $page) => $page->where('sales.data.0.id', $b->id)->where('sales.data.0.status', 'Kredit · dipotong gaji'));
        $this->delete("/KT/penjualan/{$b->id}")->assertSessionHas('error', "{$b->number} sudah dipotong gaji, tidak bisa dibatalkan.");
        $this->assertNotNull(Sale::find($b->id));
    }

    public function test_dashboard_laba_rugi_and_quick_add_buyer(): void
    {
        $this->seed(KantinSeeder::class);
        $this->asKantin();

        $this->get('/KT')->assertInertia(fn (Page $page) => $page->component('kantin/dashboard')
            ->where('company.code', 'KT')->where('nav.0.items.0.href', url('/KT/kasir'))
            ->where('owing.people', fn ($n) => $n > 0)->has('daily')->where('sum.count', fn ($n) => $n > 0)->has('top')->has('pay', 2)->has('costs.operating'));
        $this->get('/KT/laba-rugi')->assertInertia(fn (Page $page) => $page->component('kantin/profit')
            ->where('period', fn ($id) => $id !== null)->where('days', fn ($days) => count($days) > 0)
            ->where('total.margin', fn ($m) => $m > 0)->has('overpriced', 5));

        $this->post('/KT/kasir/pembeli', ['code' => 'k-99', 'name' => 'Baru', 'role' => 'staff'])->assertSessionHas('success');
        $this->assertTrue(Contact::where('code', 'K-99')->sole()->is_staff);
        $this->post('/KT/kasir/pembeli', ['code' => 'K-99', 'name' => 'Lagi', 'role' => 'staff'])->assertSessionHasErrors('code');
    }

    public function test_the_dasbor_lists_the_notes_rung_between_two_clock_times(): void
    {
        $tea = $this->item('BR-TEH-RIO');
        $buyer = Contact::where('code', 'D-03')->first();
        $this->asKantin();
        foreach (['07:30' => 'cash', '10:00' => 'credit', '15:45' => 'cash'] as $at => $payment) {
            Carbon::setTestNow(BusinessTime::at("2026-10-05 {$at}")); // rung at that WITA time; the viewer (no tz cookie) is on WITA
            $this->post('/KT/kasir', ['date' => '2026-10-05', 'contact_id' => $buyer->id, 'payment' => $payment, 'lines' => [['item_id' => $tea->id, 'qty' => 1]]]);
        }

        $this->get('/KT?tanggal=2026-10-05&dari=07:00&sampai=12:00')->assertInertia(fn (Page $page) => $page->component('kantin/dashboard')
            ->where('shift.from', '07:00')->where('shift.to', '12:00')
            ->has('shift.rows', 2)->where('shift.rows.0.at', BusinessTime::iso(BusinessTime::at('2026-10-05 07:30')))->where('shift.rows.1.payment', 'credit')
            ->where('shift.byPayment.cash', ['label' => 'Tunai', 'count' => 1, 'amount' => 1000])
            ->where('shift.byPayment.credit.count', 1));
        $this->get('/KT?tanggal=2026-10-05&dari=jam7')->assertInertia(fn (Page $page) => $page->where('shift.from', '00:00')->has('shift.rows', 3));
    }

    public function test_laba_rugi_takes_staff_salaries_estimated_until_posted(): void
    {
        $this->seed(KantinSeeder::class);
        $this->asKantin()->get('/KT/laba-rugi');
        $period = Period::where('code', '2026-09-P2')->sole();
        $staff = Contact::where('code', 'K-03')->sole();
        $this->post('/KT/gaji/karyawan', ['contact_id' => $staff->id, 'base_pay' => 1000000]);

        // not posted: the base pay is an estimate
        $this->get("/KT/laba-rugi?period={$period->id}")->assertInertia(fn (Page $page) => $page
            ->where('total.salaries', 1000000)->where('total.estimate', 1000000)
            ->where('total', fn ($t) => abs($t['net'] - ($t['margin'] - 1000000)) < 0.01)
            ->missing('byPeriod')); // the page shows the picked period only

        // posted with a bonus: the slip's gross, no estimate (its kantin deduction is not a lower cost)
        $this->post('/KT/gaji/posting', ['period' => $period->id, 'kantin' => [$staff->id], 'lines' => [$staff->id => ['bonus' => 200000]]])->assertSessionHas('success');
        $this->get("/KT/laba-rugi?period={$period->id}")->assertInertia(fn (Page $page) => $page->where('total.salaries', 1200000)->where('total.estimate', 0));

        $pnl = app(Figures::class)->pnl(Company::KANTIN, '2026-09-P2');
        $this->assertSame(['Gaji karyawan', 1200000.0], collect($pnl['beban'])->last());
    }

    public function test_kantin_pages_are_only_under_kt(): void
    {
        $this->actingAs(User::where('email', 'owner@armada.test')->first());
        $this->get('/HL/kasir')->assertNotFound();
        $this->get('/WS/siapa-berutang')->assertNotFound();
        $this->asKantin()->get('/HL')->assertNotFound();
    }
}
