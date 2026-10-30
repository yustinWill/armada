<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Item;
use App\Models\Kantin\Sale;
use App\Models\User;
use App\Services\Stock;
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

    public function test_a_potong_sale_from_the_kasir_posts_stock_at_moving_average_hpp_and_writes_a_deduction(): void
    {
        $milk = $this->item('BR-MILKU-STRAWBERRY'); // 77 opening @3000 + 12 bought @3000
        Stock::post($milk, '2026-10-01', 11, 4000, 'adjustment'); // now 100 on hand, value 311000 → average 3110
        $before = $milk->onHand();
        $buyer = Contact::where('code', 'K-02')->first();

        $this->asKantin()->post('/KT/kasir', ['date' => '2026-10-05', 'contact_id' => $buyer->id, 'payment' => 'potong',
            'lines' => [['item_id' => $milk->id, 'qty' => 2]]])->assertRedirect()->assertSessionHas('success', 'KS-2610-0001 tersimpan · Potong gaji · Rp 10.000');

        $sale = Sale::with('lines')->sole();
        $this->assertSame([10000.0, 6220.0, 3110.0], [$sale->total, $sale->hpp, $sale->lines[0]->cost]); // 2 × 5000 sell, 2 × 3110 HPP
        $this->assertSame($before - 2, $milk->onHand());
        $deduction = Deduction::withoutGlobalScopes()->where('source', 'kantin_sale')->sole();
        $this->assertSame([$buyer->id, $this->kt->id, $sale->id, 10000.0], [$deduction->contact_id, $deduction->company_id, $deduction->source_id, $deduction->amount]);
        $this->assertNull($deduction->settled_at);

        $this->get('/KT/kasir')->assertInertia(fn (Page $page) => $page->component('kantin/kasir')
            ->where('date', '2026-10-05')->has('sales', 1)->where('sales.0.number', 'KS-2610-0001')->where('sales.0.status', 'Potong gaji · menunggu slip')
            ->where('items.0.id', $milk->id) // the best seller first
            ->where('buyers', fn ($buyers) => collect($buyers)->firstWhere('value', $buyer->id)['potong'] == 10000));
    }

    public function test_a_walk_in_pays_cash_only_and_credit_waits_in_siapa_berutang_until_paid(): void
    {
        $tea = $this->item('BR-TEH-RIO');
        $this->asKantin();

        $this->post('/KT/kasir', ['date' => '2026-10-05', 'payment' => 'potong', 'lines' => [['item_id' => $tea->id, 'qty' => 1]]])
            ->assertSessionHasErrors(['contact_id' => 'Kredit dan potong gaji perlu pembeli.']);
        $this->post('/KT/kasir', ['date' => '2026-10-06', 'payment' => 'cash', 'lines' => [['item_id' => $tea->id, 'qty' => 1]]])->assertSessionHasErrors('date');
        $this->post('/KT/kasir', ['date' => '2026-10-05', 'payment' => 'cash', 'lines' => []])->assertSessionHasErrors('lines');
        $this->post('/KT/kasir', ['date' => '2026-10-05', 'payment' => 'cash', 'lines' => [['item_id' => $tea->id, 'qty' => 1]]])->assertSessionHas('success');
        $this->assertNull(Sale::sole()->contact_id);

        $buyer = Contact::where('code', 'D-03')->first();
        $this->post('/KT/kasir', ['date' => '2026-10-05', 'contact_id' => $buyer->id, 'payment' => 'credit', 'lines' => [['item_id' => $tea->id, 'qty' => 3]]]);
        $this->assertSame(0, Deduction::count());

        $this->get('/KT/siapa-berutang?contact='.$buyer->id)->assertInertia(fn (Page $page) => $page->component('kantin/debts/index')
            ->has('rows.data', 1)->where('rows.data.0.id', $buyer->id)->where('rows.data.0.credit', 3000)->where('rows.data.0.kind', 'Sopir')
            ->where('totals.owed', 3000)->missing('notes')
            ->reloadOnly('notes', fn (Page $reload) => $reload->has('notes.sales', 1)->where('notes.sales.0.status', 'Kredit · belum dibayar')));

        $this->post("/KT/siapa-berutang/{$buyer->id}/lunas")->assertSessionHas('success', "Pelunasan {$buyer->label} Rp 3.000 tersimpan.");
        $this->assertNotNull(Sale::where('payment', 'credit')->sole()->paid_at);
        $this->post("/KT/siapa-berutang/{$buyer->id}/lunas")->assertStatus(409);
        $this->get('/KT/siapa-berutang')->assertInertia(fn (Page $page) => $page->has('rows.data', 0));
    }

    public function test_a_kasir_rings_credit_only_and_a_kepala_moves_it_to_potong_gaji(): void
    {
        $tea = $this->item('BR-TEH-RIO');
        $buyer = Contact::where('code', 'D-03')->first();
        $kasir = User::where('email', 'kasir@armada.test')->first();
        $kepala = User::where('email', 'kantin@armada.test')->first();
        $ring = ['date' => '2026-10-05', 'contact_id' => $buyer->id, 'lines' => [['item_id' => $tea->id, 'qty' => 1]]];

        $this->actingAs($kasir)->get('/KT/kasir')->assertInertia(fn (Page $page) => $page->where('payments', ['cash' => 'Tunai', 'credit' => 'Kredit']));
        $this->post('/KT/kasir', $ring + ['payment' => 'potong'])->assertSessionHasErrors('payment');
        $this->post('/KT/kasir', $ring + ['payment' => 'credit'])->assertSessionHas('success');
        $this->post('/KT/kasir', $ring + ['payment' => 'credit'])->assertSessionHas('success');
        [$first, $second] = Sale::orderBy('id')->get();
        $this->post("/KT/siapa-berutang/{$buyer->id}/potong", ['sales' => [$first->id]])->assertForbidden();
        $this->assertSame(0, Deduction::count());

        $this->actingAs($kepala)->post("/KT/siapa-berutang/{$buyer->id}/potong", ['sales' => [$first->id]])
            ->assertSessionHas('success', "1 nota {$buyer->label} Rp 1.000 dipindah ke potong gaji.");
        $first->refresh();
        $this->assertSame(['potong', $kepala->id], [$first->payment, $first->potong_by]);
        $this->assertNotNull($first->potong_at);
        $this->assertSame([$first->id, 1000.0], [Deduction::sole()->source_id, Deduction::sole()->amount]);
        $this->assertSame('credit', $second->fresh()->payment); // only the ticked note moves

        $this->post("/KT/siapa-berutang/{$buyer->id}/potong", ['sales' => [$first->id]])->assertSessionHasErrors('sales.0'); // already potong
        $this->post("/KT/siapa-berutang/{$buyer->id}/lunas");
        $this->post("/KT/siapa-berutang/{$buyer->id}/potong", ['sales' => [$second->id]])->assertSessionHasErrors('sales.0'); // paid in cash
        $this->get("/KT/penjualan/{$first->id}")->assertInertia(fn (Page $page) => $page->where('sale.potongBy', fn ($by) => str_starts_with($by, $kepala->name.' · ')));

        // a Kepala at the till may still ring potong directly, recorded as theirs
        $this->post('/KT/kasir', $ring + ['payment' => 'potong'])->assertSessionHas('success');
        $this->assertSame($kepala->id, Sale::latest('id')->first()->potong_by);
    }

    public function test_penjualan_lists_shows_and_cancels_but_not_a_sale_netted_on_a_slip(): void
    {
        $this->seed(KantinSeeder::class);
        [$a, $b] = Sale::withoutGlobalScopes()->with('contact')->where('payment', 'potong')->latest('id')->take(2)->get();
        $this->asKantin();

        $this->get('/KT/penjualan?tab=potong&per_page=25')->assertInertia(fn (Page $page) => $page->component('kantin/sales/index')
            ->where('sales.total', Sale::withoutGlobalScopes()->where('payment', 'potong')->count())->where('filters.tab', 'potong')
            ->where('sum', fn ($sum) => abs($sum - Sale::withoutGlobalScopes()->where('payment', 'potong')->sum('total')) < 0.01));
        $this->get('/KT/penjualan?q='.urlencode($a->contact->name))->assertInertia(fn (Page $page) => $page
            ->where('sales.data', fn ($rows) => collect($rows)->pluck('buyer')->unique()->values()->all() === [$a->contact->label]));
        $this->get("/KT/penjualan/{$a->id}")->assertInertia(fn (Page $page) => $page->component('kantin/sales/show')
            ->where('sale.number', $a->number)->has('sale.lines', $a->lines()->count())->where('sale.settled', false));

        $this->delete("/KT/penjualan/{$a->id}", ['to_list' => 1])->assertRedirect('/KT/penjualan')->assertSessionHas('success');
        $this->assertNull(Sale::find($a->id));
        $this->assertSame(0, Deduction::where('source', 'kantin_sale')->where('source_id', $a->id)->count());

        Deduction::where('source', 'kantin_sale')->where('source_id', $b->id)->update(['settled_at' => now(), 'settled_by' => 'slip:1']);
        $this->delete("/KT/penjualan/{$b->id}")->assertSessionHas('error', "{$b->number} sudah dipotong di slip, tidak bisa dibatalkan.");
        $this->assertNotNull(Sale::find($b->id));
    }

    public function test_dashboard_laba_rugi_and_quick_add_buyer(): void
    {
        $this->seed(KantinSeeder::class);
        $this->asKantin();

        $this->get('/KT')->assertInertia(fn (Page $page) => $page->component('kantin/dashboard')
            ->where('company.code', 'KT')->where('nav.0.items.0.href', url('/KT/kasir'))
            ->where('owing.people', fn ($n) => $n > 0)->has('daily')->where('day.count', fn ($n) => $n > 0));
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
            Carbon::setTestNow("2026-10-05 {$at}");
            $this->post('/KT/kasir', ['date' => '2026-10-05', 'contact_id' => $buyer->id, 'payment' => $payment, 'lines' => [['item_id' => $tea->id, 'qty' => 1]]]);
        }

        $this->get('/KT?tanggal=2026-10-05&dari=07:00&sampai=12:00')->assertInertia(fn (Page $page) => $page->component('kantin/dashboard')
            ->where('shift.from', '07:00')->where('shift.to', '12:00')
            ->has('shift.rows', 2)->where('shift.rows.0.time', '07:30')->where('shift.rows.1.payment', 'credit')
            ->where('shift.byPayment.cash', ['label' => 'Tunai', 'count' => 1, 'amount' => 1000])
            ->where('shift.byPayment.credit.count', 1)->where('shift.byPayment.potong.count', 0));
        $this->get('/KT?tanggal=2026-10-05&dari=jam7')->assertInertia(fn (Page $page) => $page->where('shift.from', '00:00')->has('shift.rows', 3));
    }

    public function test_kantin_pages_are_only_under_kt(): void
    {
        $this->actingAs(User::where('email', 'owner@armada.test')->first());
        $this->get('/HL/kasir')->assertNotFound();
        $this->get('/WS/siapa-berutang')->assertNotFound();
        $this->asKantin()->get('/HL')->assertNotFound();
    }
}
