<?php

namespace Tests\Feature\Ui;

use App\Models\ChangeLog;
use App\Models\Company;
use App\Models\Contact;
use App\Models\Deduction;
use App\Models\Hauling\Expense;
use App\Models\Hauling\Truck;
use App\Models\Item;
use App\Models\Kantin\Sale;
use App\Models\Period;
use App\Models\User;
use App\Models\Workshop\Commission;
use App\Models\Workshop\Opname;
use App\Models\Workshop\Receipt;
use App\Models\Workshop\Vehicle;
use App\Models\Workshop\WorkOrder;
use App\Services\Stock;
use App\Support\BusinessTime;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** The new (Inertia) Bengkel WSTA pages: every page renders, and every action of the admin's day goes through them. */
class WorkshopPagesTest extends TestCase
{
    use RefreshDatabase;

    private Company $ws;

    private User $admin;

    private Item $part;

    private Item $service;

    private Contact $m1;

    private Contact $m2;

    private Contact $customer;

    private Vehicle $truck;

    private Vehicle $outside;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-10-20 10:00'); // 18:00 WITA: the same date in UTC and in WITA, whatever the time the suite runs
        $this->ws = Company::create(['code' => 'WS', 'name' => 'Bengkel WSTA', 'short' => 'Bengkel']);
        $hl = Company::create(['code' => 'HL', 'name' => 'Armada Hauling', 'short' => 'Hauling']);
        Truck::create(['company_id' => $hl->id, 'code' => 'AL 01']);
        Period::create(['company_id' => $this->ws->id, 'code' => 'P', 'name' => 'Periode ini',
            'starts_on' => today()->subDays(10)->toDateString(), 'ends_on' => today()->addDays(5)->toDateString()]);
        $this->part = Item::create(['company_id' => $this->ws->id, 'code' => 'BR-1', 'name' => 'Oli', 'kind' => 'part', 'sell_price' => 3000, 'min_stock' => 2]);
        $this->service = Item::create(['company_id' => $this->ws->id, 'code' => 'SV-1', 'name' => 'Servis rem', 'kind' => 'service', 'sell_price' => 100000]);
        Stock::post($this->part, today()->subDays(20), 10, 1000, 'opening');
        $this->m1 = Contact::create(['code' => 'M-01', 'name' => 'Agus', 'is_mechanic' => true]);
        $this->m2 = Contact::create(['code' => 'M-02', 'name' => 'Budi', 'is_mechanic' => true]);
        foreach ([$this->m1, $this->m2] as $m) {
            $m->bengkels()->attach($this->ws->id); // they work at WS (Mekanik's Bengkel)
        }
        $this->customer = Contact::create(['code' => 'C-01', 'name' => 'PT Luar', 'is_customer' => true]);
        $this->truck = Vehicle::updateOrCreate(['company_id' => $this->ws->id, 'code' => 'AL 01'], ['type' => 'internal']);
        $this->outside = Vehicle::create(['company_id' => $this->ws->id, 'code' => 'KT 1 AB', 'type' => 'external', 'contact_id' => $this->customer->id]);
        $this->admin = User::create(['name' => 'Admin Bengkel', 'email' => 'ws@test', 'password' => 'secret']);
        $this->admin->companies()->attach($this->ws, ['role' => 'kepala']);
        $this->actingAs($this->admin);
    }

    private function form(array $attrs = []): array
    {
        return $attrs + [
            'vehicle_id' => $this->outside->id, 'contact_id' => $this->customer->id, 'in_at' => now()->subHours(3)->format('Y-m-d\TH:i'), 'out_at' => null,
            'payment' => 'credit', 'mechanics' => [$this->m1->id], 'complaint' => 'Rem bunyi',
            'parts' => [['item_id' => $this->part->id, 'qty' => 2, 'price' => 3000]],
            'services' => [['item_id' => $this->service->id, 'qty' => 1, 'price' => 100000, 'mechanics' => [$this->m1->id, $this->m2->id]]],
        ];
    }

    public function test_work_order_create_edit_finish_and_its_pages(): void
    {
        $this->get('/WS/work-order/baru')->assertOk()->assertInertia(fn (Page $p) => $p->component('workshop/work-orders/form')
            ->where('workOrder', null)->has('options.vehicles', 2)->where('options.parts.0.onHand', 10)->where('options.parts.0.avgCost', 1000)->has('options.services', 1));

        $this->post('/WS/work-order', $this->form())->assertRedirect()->assertSessionHas('success');
        $wo = WorkOrder::sole();
        $this->assertSame([106000.0, null, 10.0], [$wo->total, $wo->out_at, $this->part->onHand()], 'nothing leaves stock while in the workshop');
        $this->assertEqualsCanonicalizing([$this->m1->id], $wo->mechanics->pluck('id')->all());

        $this->get('/WS/work-order')->assertInertia(fn (Page $p) => $p->component('workshop/work-orders/index')
            ->where('counts.open', 1)->has('workOrders.data', 1)->where('workOrders.data.0.vehicle', 'KT 1 AB')->where('workOrders.data.0.mechanics', ['Agus']));
        $this->get('/WS/work-order?tab=done')->assertInertia(fn (Page $p) => $p->has('workOrders.data', 0));
        $this->get("/WS/work-order/{$wo->id}/ubah")->assertInertia(fn (Page $p) => $p->component('workshop/work-orders/form')
            ->where('workOrder.number', $wo->number)->has('workOrder.parts', 1)->where('workOrder.services.0.mechanics', [$this->m1->id, $this->m2->id]));

        // edit: one more part, the second service mechanic dropped
        $form = $this->form(['parts' => [['item_id' => $this->part->id, 'qty' => 3, 'price' => 3000]]]);
        $form['services'][0]['mechanics'] = [$this->m2->id];
        $this->put("/WS/work-order/{$wo->id}", $form)->assertRedirect("/WS/work-order/{$wo->id}");
        $this->assertSame(109000.0, $wo->fresh()->total);

        $this->post("/WS/work-order/{$wo->id}/selesai")->assertSessionHas('success');
        $wo->refresh();
        $this->assertNotNull($wo->out_at);
        $this->assertSame([7.0, 3000.0, today()->addDays(WorkOrder::CREDIT_DAYS)->toDateString()], [$this->part->onHand(), $wo->cost, $wo->due_on->toDateString()]);
        $this->post("/WS/work-order/{$wo->id}/selesai")->assertStatus(409);

        $this->get("/WS/work-order/{$wo->id}")->assertInertia(fn (Page $p) => $p->component('workshop/work-orders/show')
            ->where('workOrder.done', true)->where('workOrder.parts.0.unitCost', 1000)->where('workOrder.parts.0.margin', 6000)
            ->where('workOrder.services.0.share', 60000)->where('workOrder.billing', 'customer'));
    }

    public function test_work_order_rules_potong_internal_truck_and_validation(): void
    {
        $this->post('/WS/work-order', $this->form(['vehicle_id' => null, 'payment' => 'potong', 'contact_id' => null,
            'services' => [['item_id' => $this->part->id, 'qty' => 1, 'price' => 1, 'mechanics' => []]]]))
            ->assertSessionHasErrors(['vehicle_id', 'contact_id', 'services.0.item_id', 'services.0.mechanics']);
        $this->post('/WS/work-order', $this->form(['out_at' => now()->format('Y-m-d\TH:i'), 'parts' => [], 'services' => []]))->assertSessionHasErrors('out_at');

        // potong on an outside vehicle writes the Deduction once it is out
        $this->post('/WS/work-order', $this->form(['payment' => 'potong', 'out_at' => now()->format('Y-m-d\TH:i')]))->assertSessionHas('success');
        $this->assertSame(106000.0, (float) Deduction::where('source', 'work_order')->sole()->amount);

        // a hauling truck bills Hauling as the truck's expense
        $this->post('/WS/work-order', $this->form(['vehicle_id' => $this->truck->id, 'contact_id' => null, 'out_at' => now()->format('Y-m-d\TH:i')]))->assertSessionHas('success');
        $this->assertSame(106000.0, (float) Expense::withoutGlobalScopes()->where('kind', 'workshop')->sole()->amount);

        // the routes exist under WS only
        $this->admin->companies()->attach(Company::where('code', 'HL')->first(), ['role' => 'kepala']);
        $this->get('/HL/work-order')->assertNotFound();
    }

    public function test_board_assigns_mechanics_and_logs_their_work(): void
    {
        $this->post('/WS/work-order', $this->form(['mechanics' => []]))->assertSessionHas('success');
        $wo = WorkOrder::sole();
        $this->get('/WS/papan-mekanik')->assertInertia(fn (Page $p) => $p->component('workshop/board')
            ->has('waiting', 1)->where('stats.idle', ['Agus', 'Budi'])->has('board', 2)->has('open', 1));

        $this->post('/WS/papan-mekanik/tugaskan', ['work_order_id' => $wo->id, 'mechanics' => [$this->m2->id]])->assertSessionHas('success');
        $this->post('/WS/papan-mekanik/tugaskan', ['work_order_id' => $wo->id, 'mechanics' => []])->assertSessionHasErrors('mechanics');
        $this->get('/WS/papan-mekanik')->assertInertia(fn (Page $p) => $p->where('board.0.status', 'idle')
            ->where('board.1.status', 'working')->where('board.1.workOrderId', $wo->id)); // Budi's tile opens his job
        $this->post("/WS/work-order/{$wo->id}/selesai");

        $this->get('/WS/papan-mekanik')->assertInertia(fn (Page $p) => $p->has('waiting', 0)
            ->has('log.data', 2)->where('log.data.0.mine', 30000)->where('log.data.0.number', $wo->number));
        $this->get("/WS/papan-mekanik?mechanic={$this->m1->id}")->assertInertia(fn (Page $p) => $p->has('log.data', 1)->where('log.data.0.mechanic', 'Agus'));
    }

    public function test_the_work_order_form_knows_each_parts_default_service(): void
    {
        $this->part->update(['service_item_id' => $this->service->id]);
        $this->get('/WS/work-order/baru')->assertInertia(fn (Page $p) => $p->component('workshop/work-orders/form')
            ->where('options.parts.0.service', $this->service->id)->where('options.services.0.price', 100000));
    }

    public function test_dasbor_shows_each_mechanic_working_or_idle(): void
    {
        // a job both did, finished 5 days ago; then Agus is put on a new one
        $this->post('/WS/work-order', $this->form(['in_at' => now()->subDays(6)->format('Y-m-d\TH:i'), 'out_at' => now()->subDays(5)->format('Y-m-d\TH:i')]));
        $this->post('/WS/work-order', $this->form(['mechanics' => [$this->m1->id], 'complaint' => 'Kopling slip']))->assertSessionHas('success');
        $open = WorkOrder::whereNull('out_at')->sole();

        $this->get('/WS')->assertInertia(fn (Page $p) => $p->component('workshop/dashboard')
            ->where('mechanics.0', fn ($m) => $m['name'] === 'Agus' && $m['status'] === 'working' && ! $m['idleLong']
                && $m['detail'] === "{$open->number} · KT 1 AB · Kopling slip" && $m['since'] === BusinessTime::iso($open->in_at))
            ->where('mechanics.1', fn ($m) => $m['name'] === 'Budi' && $m['status'] === 'idle' && $m['idleLong']
                && $m['detail'] === 'Pekerjaan terakhir 5 hari lalu' && $m['jobs'] === 1));
    }

    public function test_a_mechanic_who_left_drops_off_the_board_unless_still_on_a_job(): void
    {
        $this->m2->update(['active' => false]);
        $this->get('/WS')->assertInertia(fn (Page $p) => $p->where('mechanics', fn ($m) => collect($m)->pluck('name')->all() === ['Agus']));
        $this->get('/WS/papan-mekanik')->assertInertia(fn (Page $p) => $p->has('board', 1)->where('stats.mechanics', 1)
            ->where('mechanics', [['value' => $this->m1->id, 'label' => '[M-01] Agus']]));
        $this->get('/WS/komisi')->assertInertia(fn (Page $p) => $p->has('rows', 1));
        $this->get('/WS/mekanik')->assertInertia(fn (Page $p) => $p->where('mechanics.data.1.active', false)); // the master list keeps him

        // still on an open job: shown until it is done; and his work this period keeps his commission row
        $this->post('/WS/work-order', $this->form(['mechanics' => [$this->m2->id]]));
        $this->get('/WS')->assertInertia(fn (Page $p) => $p->where('mechanics.1.name', 'Budi')->where('mechanics.1.status', 'working'));
        $this->get('/WS/work-order/'.WorkOrder::sole()->id.'/ubah')->assertInertia(fn (Page $p) => $p
            ->where('options.mechanics', fn ($o) => collect($o)->firstWhere('value', $this->m2->id)['inactive'] === true));
    }

    public function test_commission_post_and_pay(): void
    {
        $this->post('/WS/work-order', $this->form(['out_at' => now()->format('Y-m-d\TH:i')]));
        $kt = Company::create(['code' => 'KT', 'name' => 'Kantin', 'short' => 'Kantin']);
        $kredit = fn (Contact $m, float $total) => Sale::withoutGlobalScopes()->create(['company_id' => $kt->id, 'number' => 'KS-'.uniqid(),
            'date' => today()->toDateString(), 'contact_id' => $m->id, 'payment' => 'credit', 'total' => $total]);
        [$agus, $budi] = [$kredit($this->m1, 5000), $kredit($this->m2, 8000)];

        $this->get('/WS/komisi')->assertInertia(fn (Page $p) => $p->component('workshop/commissions')
            ->where('period.name', 'Periode ini')->has('rows', 2)->where('rows.0.share', 30000)->where('rows.0.kantin', 5000)
            ->where('rows.0.deductions', 0)->where('rows.0.net', 30000)->where('rows.0.posted', false));

        // only Agus is ticked: his kantin kredit is deducted, Budi's stays kredit
        $this->post('/WS/komisi/posting', ['period' => Period::sole()->id, 'kantin' => [$this->m1->id]])->assertSessionHas('success', '2 slip komisi Periode ini diposting.');
        $commission = Commission::where('contact_id', $this->m1->id)->sole();
        $this->assertSame([5000.0, 25000.0], [$commission->deductions, $commission->net]);
        $this->assertSame("komisi:{$commission->id}", Deduction::withoutGlobalScopes()->where('contact_id', $this->m1->id)->sole()->settled_by);
        $this->assertNotNull($agus->fresh()->paid_at);
        $this->assertNull($budi->fresh()->paid_at);
        $this->assertSame(0.0, Commission::where('contact_id', $this->m2->id)->sole()->deductions);

        $this->post("/WS/komisi/{$commission->id}/bayar")->assertSessionHas('success');
        $this->assertNotNull($commission->fresh()->paid_at);
        $this->post("/WS/komisi/{$commission->id}/bayar")->assertStatus(409);
        $this->get('/WS/komisi')->assertInertia(fn (Page $p) => $p->where('rows.0.paid', true)->where('rows.1.posted', true));
        $this->post("/WS/komisi/{$commission->id}/batal-bayar")->assertSessionHas('success');
        $this->assertNull($commission->fresh()->paid_at);
    }

    public function test_receivables_aging_and_instalments(): void
    {
        $this->post('/WS/work-order', $this->form(['out_at' => now()->subDays(40)->format('Y-m-d\TH:i'), 'in_at' => now()->subDays(41)->format('Y-m-d\TH:i')]));
        $wo = WorkOrder::sole();

        $this->get('/WS/piutang')->assertInertia(fn (Page $p) => $p->component('workshop/receivables')
            ->has('aging', 1)->where('aging.0.d30', 106000)->where('aging.0.total', 106000)
            ->has('groups', 1)->where('groups.0.billTo', '[C-01] PT Luar')->where('groups.0.rows.0.age', 'lewat 10 hari')->where('groups.0.rows.0.late', true));

        $this->post("/WS/piutang/{$wo->id}/bayar", ['date' => today()->toDateString(), 'amount' => 300000])->assertSessionHasErrors('amount');
        $this->post("/WS/piutang/{$wo->id}/bayar", ['date' => today()->toDateString(), 'amount' => 6000, 'note' => 'Tunai'])->assertSessionHas('success');
        $this->post("/WS/piutang/{$wo->id}/bayar", ['date' => today()->toDateString(), 'amount' => 100000])->assertSessionHas('success');
        $this->post("/WS/piutang/{$wo->id}/bayar", ['date' => today()->toDateString(), 'amount' => 1])->assertStatus(409);

        $this->get('/WS/piutang')->assertInertia(fn (Page $p) => $p->has('aging', 0)->has('groups', 0));
        $this->get('/WS/piutang?tab=paid')->assertInertia(fn (Page $p) => $p->where('groups.0.rows.0.age', 'Lunas')->has('groups.0.rows.0.receipts', 2));

        // a payment typed wrong is deleted from its work order (not another's), and the rest is owed again
        $receipt = $wo->receipts()->where('amount', 100000)->sole();
        $this->delete('/WS/piutang/'.($wo->id + 1)."/bayar/{$receipt->id}")->assertNotFound();
        $this->delete("/WS/piutang/{$wo->id}/bayar/{$receipt->id}")->assertSessionHas('success', "Pembayaran {$wo->number} dihapus.");
        $this->get('/WS/piutang')->assertInertia(fn (Page $p) => $p->where('aging.0.total', 100000)->has('groups.0.rows.0.receipts', 1));
        $this->assertTrue(ChangeLog::where('action', 'deleted')->where('subject_type', Receipt::class)->where('subject_id', $receipt->id)->exists());
    }

    public function test_stock_opname_posts_the_counted_differences(): void
    {
        $this->get('/WS/stok-opname/baru')->assertInertia(fn (Page $p) => $p->component('workshop/opnames/create')->has('parts', 1)->where('parts.0.onHand', 10));
        $this->post('/WS/stok-opname', ['date' => today()->toDateString(), 'counts' => [['item_id' => $this->part->id, 'counted' => null]]])->assertSessionHasErrors('counts');
        $this->post('/WS/stok-opname', ['date' => today()->addDay()->toDateString(), 'counts' => [['item_id' => $this->part->id, 'counted' => 8]]])->assertSessionHasErrors('date');

        $this->post('/WS/stok-opname', ['date' => today()->toDateString(), 'counted_by' => 'Gudang', 'counts' => [['item_id' => $this->part->id, 'counted' => 8]]])->assertRedirect();
        $opname = Opname::sole();
        $this->assertSame([8.0, -2000.0], [$this->part->onHand(), $opname->value]);

        $this->get('/WS/stok-opname')->assertInertia(fn (Page $p) => $p->component('workshop/opnames/index')->where('opnames.data.0.lines', 1));
        $this->get("/WS/stok-opname/{$opname->id}")->assertInertia(fn (Page $p) => $p->component('workshop/opnames/show')
            ->where('opname.lines.0.system', 10)->where('opname.lines.0.diff', -2)->where('opname.value', -2000));
    }

    public function test_vehicles_and_mechanics_masters(): void
    {
        $this->get('/WS/kendaraan')->assertInertia(fn (Page $p) => $p->component('workshop/vehicles/index')->has('vehicles.data', 2)->has('options.customers', 1));
        $this->post('/WS/kendaraan', ['code' => 'kt9876zz', 'type' => 'external'])->assertSessionHasErrors('contact_id');
        $this->post('/WS/kendaraan', ['code' => 'kt9876zz', 'type' => 'external', 'contact_id' => $this->customer->id])->assertSessionHas('success');
        $this->assertTrue(Vehicle::where('code', 'KT 9876 ZZ')->exists(), 'the plate is normalized');
        $this->post('/WS/kendaraan', ['code' => 'al01', 'type' => 'internal'])->assertSessionHasErrors('code');
        $this->put("/WS/kendaraan/{$this->outside->id}", ['code' => 'KT 1 AB', 'type' => 'franchise', 'contact_id' => $this->customer->id])->assertSessionHas('success');
        $this->assertSame('franchise', $this->outside->fresh()->type);
        $this->get('/WS/kendaraan?type=internal')->assertInertia(fn (Page $p) => $p->has('vehicles.data', 1)->where('vehicles.data.0.billing', WorkOrder::BILLINGS['hauling']));

        $this->get('/WS/mekanik')->assertInertia(fn (Page $p) => $p->component('workshop/mechanics/index')->has('mechanics.data', 2)->where('nextCode', 'M-03'));
        $this->post('/WS/mekanik', ['code' => 'M-01', 'name' => 'X'])->assertSessionHasErrors('code');
        $this->post('/WS/mekanik', ['code' => 'M-03', 'name' => 'Cahyo', 'phone' => '0812', 'bengkels' => [$this->ws->id]])->assertSessionHas('success');
        $this->assertTrue(Contact::where('code', 'M-03')->sole()->is_mechanic);
        $this->put("/WS/mekanik/{$this->m1->id}", ['code' => 'M-01', 'name' => 'Agus S', 'bengkels' => [$this->ws->id]])->assertSessionHas('success');
        $this->put("/WS/mekanik/{$this->customer->id}", ['code' => 'C-01', 'name' => 'Y'])->assertNotFound();
    }
}
