<?php

namespace Tests\Feature\Ui;

use App\Models\Company;
use App\Models\Contact;
use App\Models\Item;
use App\Models\Period;
use App\Models\Purchase;
use App\Models\StockMovement;
use App\Models\User;
use App\Services\Stock;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

/** The shared screens on the new UI: Kontak and Periode (every company), Barang & Stok with Kartu Stok and Pembelian (WS and KT). */
class SharedPagesTest extends TestCase
{
    use RefreshDatabase;

    private Company $ws;

    private Company $kt;

    private Item $oli;

    private Contact $supplier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->ws = Company::create(['code' => 'WS', 'name' => 'Bengkel WSTA', 'short' => 'Bengkel']);
        $this->kt = Company::create(['code' => 'KT', 'name' => 'Kantin', 'short' => 'Kantin']);
        Company::create(['code' => 'HL', 'name' => 'Armada Hauling', 'short' => 'Hauling']);
        $this->oli = Item::create(['company_id' => $this->ws->id, 'code' => 'BR-1', 'name' => 'Oli', 'kind' => 'part', 'unit' => 'ltr', 'buy_price' => 1000, 'sell_price' => 3000, 'min_stock' => 5]);
        Item::create(['company_id' => $this->ws->id, 'code' => 'SV-1', 'name' => 'Servis rem', 'kind' => 'service', 'sell_price' => 100000]);
        Item::create(['company_id' => $this->ws->id, 'code' => 'BR-2', 'name' => 'Baut', 'kind' => 'part']); // no buy price yet
        Item::create(['company_id' => $this->kt->id, 'code' => 'KT-1', 'name' => 'Teh', 'kind' => 'goods', 'buy_price' => 2000]);
        Stock::post($this->oli, '2026-10-01', 10, 1000, 'opening');
        $this->supplier = Contact::create(['code' => 'S-01', 'name' => 'Toko Jaya', 'is_supplier' => true]);
        Contact::create(['code' => 'D-01', 'name' => 'Dedi', 'is_driver' => true, 'is_staff' => true]);
        $admin = User::create(['name' => 'Admin Bengkel', 'email' => 'ws@test', 'password' => 'secret']);
        $admin->companies()->attach([$this->ws->id, $this->kt->id], ['role' => 'kepala']); // periods are a Kepala task
        $this->actingAs($admin);
    }

    public function test_contacts_are_one_list_with_roles_for_every_company(): void
    {
        $this->get('/WS/kontak')->assertInertia(fn (Page $p) => $p->component('shared/contacts/index')
            ->has('contacts.data', 2)->where('contacts.data.0.roles', ['driver', 'staff'])->has('roles', 6));
        $this->get('/KT/kontak?role=supplier')->assertInertia(fn (Page $p) => $p->has('contacts.data', 1)->where('contacts.data.0.code', 'S-01'));

        $this->post('/KT/kontak', ['code' => 'S-01', 'name' => 'X', 'roles' => []])->assertSessionHasErrors(['code', 'roles']);
        $this->post('/KT/kontak', ['code' => 'C-01', 'name' => 'PT Luar', 'roles' => ['customer', 'supplier']])->assertSessionHas('success');
        $c = Contact::where('code', 'C-01')->sole();
        $this->assertTrue($c->is_customer && $c->is_supplier && ! $c->is_driver);

        $this->put("/WS/kontak/{$c->id}", ['code' => 'C-01', 'name' => 'PT Luar Baru', 'phone' => '0812', 'roles' => ['customer']])->assertSessionHas('success');
        $this->assertSame(['PT Luar Baru', false], [$c->fresh()->name, $c->fresh()->is_supplier]);

        $this->delete("/WS/kontak/{$c->id}")->assertSessionHas('success');
        $this->assertNull(Contact::find($c->id));
        Purchase::create(['company_id' => $this->ws->id, 'number' => 'PB-X', 'date' => '2026-10-02', 'contact_id' => $this->supplier->id]);
        $this->delete("/WS/kontak/{$this->supplier->id}")->assertSessionHas('error');
        $this->assertNotNull($this->supplier->fresh());
    }

    public function test_a_contact_who_left_is_switched_off_and_drops_off_the_pickers(): void
    {
        $this->put("/WS/kontak/{$this->supplier->id}", ['code' => 'S-01', 'name' => 'Toko Jaya', 'roles' => ['supplier'], 'active' => false])->assertSessionHas('success');
        $this->assertFalse($this->supplier->fresh()->active);

        $this->get('/WS/kontak')->assertInertia(fn (Page $p) => $p->where('filters.status', 'active')->has('contacts.data', 1)->where('inactive', 1));
        $this->get('/WS/kontak?status=inactive')->assertInertia(fn (Page $p) => $p->has('contacts.data', 1)->where('contacts.data.0.active', false));
        $this->get('/WS/kontak?status=all')->assertInertia(fn (Page $p) => $p->has('contacts.data', 2));

        // still sent to the purchase form, flagged, so an old purchase keeps showing its supplier; the picker hides it otherwise
        $this->get('/WS/pembelian/baru')->assertInertia(fn (Page $p) => $p->where('options.suppliers.0.inactive', true));
        $this->put("/WS/kontak/{$this->supplier->id}", ['code' => 'S-01', 'name' => 'Toko Jaya', 'roles' => ['supplier'], 'active' => true]);
        $this->get('/WS/pembelian/baru')->assertInertia(fn (Page $p) => $p->missing('options.suppliers.0.inactive'));
    }

    public function test_periods_belong_to_the_company(): void
    {
        Period::create(['company_id' => $this->kt->id, 'code' => '2026-10-P1', 'name' => 'Okt periode 1', 'starts_on' => '2026-10-01', 'ends_on' => '2026-10-15']);
        $this->get('/WS/periode')->assertInertia(fn (Page $p) => $p->component('shared/periods/index')->has('periods.data', 0));

        $this->post('/WS/periode', ['code' => '2026-10-P1', 'name' => 'Okt periode 1', 'starts_on' => '2026-10-01', 'ends_on' => '2026-10-14'])->assertSessionHas('success');
        // a period is half a month (1–14 or 15–end), nothing else
        $this->post('/WS/periode', ['code' => '2026-10-X', 'name' => 'Salah', 'starts_on' => '2026-10-02', 'ends_on' => '2026-10-20'])->assertSessionHasErrors('starts_on');
        $this->post('/WS/periode', ['code' => '2026-10-X', 'name' => 'Salah', 'starts_on' => '2026-10-01', 'ends_on' => '2026-10-15'])->assertSessionHasErrors('starts_on');
        $this->post('/WS/periode', ['code' => '2026-10-P1', 'name' => 'Dobel', 'starts_on' => '2026-10-16', 'ends_on' => '2026-10-01'])->assertSessionHasErrors(['code', 'ends_on']);
        $this->get('/WS/periode')->assertInertia(fn (Page $p) => $p->has('periods.data', 1)->where('periods.data.0.days', 14)->where('periods.data.0.locked', false));

        $period = Period::withoutGlobalScopes()->where('company_id', $this->ws->id)->sole();
        $this->put("/WS/periode/{$period->id}", ['code' => '2026-10-P1', 'name' => 'Okt P1', 'starts_on' => '2026-10-01', 'ends_on' => '2026-10-14'])->assertSessionHas('success');
        $this->assertSame('2026-10-14', $period->fresh()->ends_on->toDateString());
        $kt = Period::withoutGlobalScopes()->where('company_id', $this->kt->id)->sole();
        $this->put("/WS/periode/{$kt->id}", [])->assertNotFound();
    }

    public function test_items_list_with_stock_hpp_filters_and_add_edit(): void
    {
        $this->get('/WS/barang')->assertInertia(fn (Page $p) => $p->component('shared/items/index')
            ->has('items.data', 3)->where('items.data.1.code', 'BR-1')->where('items.data.1.onHand', 10)->where('items.data.1.avg', 1000)
            ->where('items.data.1.stockValue', 10000)->where('stockValue', 10000)->where('options.defaultKind', 'part'));
        $this->get('/WS/barang?flag=no_cost')->assertInertia(fn (Page $p) => $p->has('items.data', 1)->where('items.data.0.code', 'BR-2'));
        $this->get('/WS/barang?flag=low')->assertInertia(fn (Page $p) => $p->has('items.data', 1)->where('items.data.0.code', 'BR-2')); // 0 ≤ 0; oli 10 > 5
        $this->get('/KT/barang')->assertInertia(fn (Page $p) => $p->has('items.data', 1)->where('options.defaultKind', 'goods'));
        $this->get('/HL/barang')->assertNotFound();

        $this->post('/WS/barang', ['code' => 'BR-1', 'name' => 'Dobel', 'kind' => 'part', 'unit' => 'pcs', 'buy_price' => 0, 'sell_price' => 0, 'min_stock' => 0])->assertSessionHasErrors('code');
        $this->post('/KT/barang', ['code' => 'BR-1', 'name' => 'Kopi', 'kind' => 'goods', 'unit' => 'sachet', 'buy_price' => 1500, 'sell_price' => 3000, 'min_stock' => 10])
            ->assertSessionHas('success'); // codes are per company
        $this->put("/WS/barang/{$this->oli->id}", ['code' => 'BR-1', 'name' => 'Oli mesin', 'kind' => 'part', 'unit' => 'ltr', 'buy_price' => 1000, 'sell_price' => 3500, 'min_stock' => 12])
            ->assertSessionHas('success');
        $this->get('/WS/barang?flag=low')->assertInertia(fn (Page $p) => $p->has('items.data', 2));
        $this->get("/KT/barang/{$this->oli->id}")->assertNotFound();
    }

    public function test_a_part_can_name_its_default_service(): void
    {
        $rem = Item::where('company_id', $this->ws->id)->where('code', 'SV-1')->sole();
        $form = fn (array $attrs) => $attrs + ['name' => 'Kampas', 'kind' => 'part', 'unit' => 'set', 'buy_price' => 0, 'sell_price' => 90000, 'min_stock' => 0];

        $this->get('/WS/barang')->assertInertia(fn (Page $p) => $p->where('options.services', [['value' => $rem->id, 'label' => '[SV-1] Servis rem', 'price' => 100000]]));
        $this->post('/WS/barang', $form(['code' => 'BR-KAMPAS', 'service_item_id' => $rem->id]))->assertSessionHas('success');
        $kampas = Item::where('code', 'BR-KAMPAS')->sole();
        $this->assertSame($rem->id, $kampas->service_item_id);
        $this->get('/WS/barang?q=KAMPAS')->assertInertia(fn (Page $p) => $p->where('items.data.0.serviceItemId', $rem->id));

        $this->post('/WS/barang', $form(['code' => 'BR-X', 'service_item_id' => $this->oli->id]))->assertSessionHasErrors('service_item_id'); // a part, not a service
        $kt = Item::withoutGlobalScopes()->where('company_id', $this->kt->id)->sole();
        $this->post('/WS/barang', $form(['code' => 'BR-Y', 'service_item_id' => $kt->id]))->assertSessionHasErrors('service_item_id'); // another company's
        $this->put("/WS/barang/{$kampas->id}", $form(['code' => 'BR-KAMPAS', 'kind' => 'service', 'service_item_id' => $rem->id]))->assertSessionHas('success');
        $this->assertNull($kampas->fresh()->service_item_id); // a service brings no other service
    }

    public function test_stock_card_runs_balance_and_average_over_all_movements(): void
    {
        Stock::post($this->oli, '2026-10-03', 10, 2000, 'purchase', 7, 'PB-2610-0007');
        Stock::post($this->oli, '2026-10-05', -4, null, 'work_order', 9, 'WO-2610-0009 · KT 1 AB'); // at 1500

        $this->get("/WS/barang/{$this->oli->id}")->assertInertia(fn (Page $p) => $p->component('shared/items/show')
            ->where('item.onHand', 16)->where('item.avg', 1500)->has('movements.data', 3)
            ->where('movements.data.1.balanceQty', 20)->where('movements.data.1.avg', 1500)
            ->where('movements.data.2.qty', -4)->where('movements.data.2.unitCost', 1500)->where('movements.data.2.balanceValue', 24000)
            ->where('movements.data.2.href', url('/WS/work-order/9'))->where('movements.data.0.href', null)); // opening has no document
        $this->get("/WS/barang/{$this->oli->id}?source=work_order")->assertInertia(fn (Page $p) => $p
            ->has('movements.data', 1)->where('movements.data.0.balanceQty', 16)); // the running balance still counts the filtered-out rows
    }

    public function test_purchase_create_edit_view_posts_and_reposts_stock(): void
    {
        $this->get('/WS/pembelian/baru')->assertInertia(fn (Page $p) => $p->component('shared/purchases/form')
            ->where('purchase', null)->has('options.items', 2)->where('options.items.1.price', 1000)->has('options.suppliers', 1));

        $form = ['date' => '2026-10-04', 'contact_id' => $this->supplier->id, 'supplier_invoice' => 'F-88', 'payment' => 'cash', 'due_on' => '2026-11-01',
            'lines' => [['item_id' => $this->oli->id, 'qty' => 10, 'price' => 2000]]];
        $this->post('/WS/pembelian', $form)->assertRedirect()->assertSessionHas('success');
        $purchase = Purchase::sole();
        $this->assertSame(['PB-2610-0001', 20000.0, null], [$purchase->number, $purchase->total, $purchase->due_on]);
        $this->assertSame([20.0, 1500.0], [$this->oli->onHand(), $this->oli->averageCost()]);

        $this->get('/WS/pembelian')->assertInertia(fn (Page $p) => $p->component('shared/purchases/index')
            ->has('purchases.data', 1)->where('purchases.data.0.supplier', '[S-01] Toko Jaya')->where('total', 20000));
        $this->get('/WS/pembelian?q=jaya')->assertInertia(fn (Page $p) => $p->has('purchases.data', 1));
        $this->get('/WS/pembelian?q=zzz')->assertInertia(fn (Page $p) => $p->has('purchases.data', 0));
        $this->get("/WS/pembelian/{$purchase->id}/ubah")->assertInertia(fn (Page $p) => $p->component('shared/purchases/form')
            ->where('purchase.number', 'PB-2610-0001')->where('purchase.lines.0.qty', 10));

        // edit: credit, cheaper, fewer; the stock-in is replaced, not added
        $this->put("/WS/pembelian/{$purchase->id}", ['payment' => 'credit', 'due_on' => '2026-11-04', 'lines' => [['item_id' => $this->oli->id, 'qty' => 5, 'price' => 1000]]] + $form)
            ->assertRedirect("/WS/pembelian/{$purchase->id}");
        $this->assertSame([5000.0, '2026-11-04'], [$purchase->fresh()->total, $purchase->fresh()->due_on->toDateString()]);
        $this->assertSame([15.0, 1000.0], [$this->oli->onHand(), $this->oli->averageCost()]);
        $this->assertSame(1, StockMovement::where('source', 'purchase')->count());

        $this->get("/WS/pembelian/{$purchase->id}")->assertInertia(fn (Page $p) => $p->component('shared/purchases/show')
            ->where('purchase.credit', true)->where('purchase.lines.0.item', '[BR-1] Oli')->where('purchase.lines.0.amount', 5000)
            ->where('purchase.supplierCode', 'S-01')->where('purchase.lines.0.itemId', $this->oli->id)); // the facts link to them

        // Lark's opening balance can't be edited: the list offers no Ubah for it (it used to, and edit() answered 409)
        $purchase->update(['source' => 'lark']);
        $this->get('/WS/pembelian')->assertInertia(fn (Page $p) => $p->where('purchases.data.0.lark', true));
        $this->get("/WS/pembelian/{$purchase->id}/ubah")->assertStatus(409);
        $this->get("/WS/barang/{$this->oli->id}")->assertInertia(fn (Page $p) => $p->where('movements.data.1.href', url("/WS/pembelian/{$purchase->id}")));
        $this->get("/KT/pembelian/{$purchase->id}")->assertNotFound();
        $this->get('/HL/pembelian')->assertNotFound();
    }

    public function test_an_item_bought_per_dus_comes_into_stock_per_piece(): void
    {
        $item = ['code' => 'KT-COLA', 'name' => 'Cola', 'kind' => 'goods', 'unit' => 'pcs', 'buy_price' => 4000, 'sell_price' => 4300, 'min_stock' => 0];
        $this->post('/KT/barang', $item + ['pack_unit' => 'Dus', 'pack_size' => null])->assertSessionHasErrors(['pack_size' => 'Isi per satuan beli wajib diisi.']);
        $this->post('/KT/barang', $item + ['pack_unit' => 'Dus', 'pack_size' => 1])->assertSessionHasErrors('pack_size');
        $this->post('/KT/barang', $item + ['pack_unit' => 'Dus', 'pack_size' => 24])->assertSessionHas('success');
        $cola = Item::withoutGlobalScopes()->where('code', 'KT-COLA')->sole();
        $this->assertSame(['dus', 24.0], [$cola->pack_unit, $cola->pack_size]);
        $this->get('/KT/barang?q=COLA')->assertInertia(fn (Page $p) => $p->where('items.data.0.packUnit', 'dus')->where('items.data.0.packSize', 24));
        $this->get('/KT/pembelian/baru')->assertInertia(fn (Page $p) => $p
            ->where('options.items', fn ($items) => collect($items)->firstWhere('value', $cola->id)['packSize'] == 24));

        // 2 dus at Rp 96.000 a dus, and 6 loose pcs at Rp 4.500: 54 pcs in, the dus at Rp 4.000 a piece
        $this->post('/KT/pembelian', ['date' => '2026-10-04', 'contact_id' => $this->supplier->id, 'payment' => 'cash', 'lines' => [
            ['item_id' => $cola->id, 'qty' => 2, 'pack_size' => 24, 'price' => 96000],
            ['item_id' => $this->ktTea()->id, 'qty' => 6, 'price' => 4500],
        ]])->assertSessionHas('success');
        $purchase = Purchase::withoutGlobalScopes()->sole();
        $this->assertSame(219000.0, $purchase->total);
        $this->assertSame([48.0, 4000.0], [$cola->onHand(), $cola->averageCost()]);
        $this->get("/KT/pembelian/{$purchase->id}")->assertInertia(fn (Page $p) => $p
            ->where('purchase.lines.0.packUnit', 'dus')->where('purchase.lines.0.packSize', 24)->where('purchase.lines.1.packUnit', null));

        // a later change of the dus size never rewrites this purchase
        $cola->update(['pack_size' => 12]);
        $purchase->post();
        $this->assertSame(48.0, $cola->onHand());

        $this->put("/KT/barang/{$cola->id}", $item + ['pack_unit' => '', 'pack_size' => 12])->assertSessionHas('success'); // no unit = no pack
        $this->assertSame([null, null], [$cola->fresh()->pack_unit, $cola->fresh()->pack_size]);
    }

    private function ktTea(): Item
    {
        return Item::withoutGlobalScopes()->where('company_id', $this->kt->id)->where('code', 'KT-1')->sole();
    }

    public function test_purchase_validation_and_the_supplier_quick_add(): void
    {
        $service = Item::where('code', 'SV-1')->first();
        $tea = Item::withoutGlobalScopes()->where('code', 'KT-1')->first();
        $driver = Contact::where('code', 'D-01')->first();
        $this->post('/WS/pembelian', ['date' => '2026-10-04', 'contact_id' => $driver->id, 'payment' => 'credit', 'lines' => [
            ['item_id' => $service->id, 'qty' => 0, 'price' => -1], ['item_id' => $tea->id, 'qty' => 1, 'price' => 1],
        ]])->assertSessionHasErrors(['contact_id', 'due_on', 'lines.0.item_id', 'lines.0.qty', 'lines.0.price', 'lines.1.item_id']);
        $this->post('/WS/pembelian', ['date' => '2026-10-04', 'contact_id' => $this->supplier->id, 'payment' => 'cash', 'lines' => []])->assertSessionHasErrors('lines');
        $this->assertSame(0, Purchase::count());

        // quick-add from the form: back() lands on the form again, with the new supplier among the options
        $this->from('/KT/pembelian/baru')->post('/KT/kontak', ['code' => 'S-02', 'name' => 'Pasar Baru', 'roles' => ['supplier']])->assertRedirect('/KT/pembelian/baru');
        $this->get('/KT/pembelian/baru')->assertInertia(fn (Page $p) => $p->has('options.suppliers', 2)->where('options.suppliers.1.code', 'S-02')->has('options.items', 1));
    }
}
